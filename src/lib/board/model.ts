import { highlightsSchema } from "./highlight-model.ts";
import { shapeAnchor, shapeTypes } from "./shapes.ts";
import { z } from "zod";

const finite = z.number().finite();
const dimension = finite.positive().max(100_000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex color");
const point = z.strictObject({ x: finite, y: finite });
const base = {
  id: z.uuid(),
  groupId: z.uuid().nullable().optional(),
  locked: z.boolean().optional(),
  x: finite.default(0),
  y: finite.default(0),
  width: dimension.default(200),
  height: dimension.default(160),
  rotation: finite.min(0).lt(360).default(0),
  zIndex: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).default(0),
};

export const stickyNoteSchema = z.strictObject({
  ...base,
  type: z.literal("sticky-note"),
  fontSize: finite.min(8).max(256).optional(),
  textColor: color.optional(),
  fontWeight: z.enum(["normal", "bold"]).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  text: z.string().max(10_000).default(""),
  highlights: highlightsSchema.optional(),
  backgroundColor: color.default("#fff59d"),
});
export const textSchema = z.strictObject({
  ...base,
  type: z.literal("text"),
  content: z.string().max(10_000).default(""),
  highlights: highlightsSchema.optional(),
  fontSize: finite.min(8).max(256).default(24),
  textColor: color.default("#222222"),
});
export const shapeSchema = z.strictObject({
  ...base,
  type: z.literal("shape"),
  shapeType: z.enum(shapeTypes).default("rectangle"),
  fontWeight: z.enum(["normal", "bold"]).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  text: z.string().max(10_000).default(""),
  highlights: highlightsSchema.optional(),
  fontSize: finite.min(8).max(256).default(20),
  textColor: color.default("#222222"),
  fill: color.default("#ffffff"),
  borderColor: color.default("#222222"),
  borderWidth: finite.min(0).max(32).default(2),
});

export const stickerSchema = z.strictObject({
  ...base,
  type: z.literal("sticker"),
  width: dimension.default(96),
  height: dimension.default(96),
  assetId: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/).default("celebrate"),
});

// Attached anchors are fractions of the target's unrotated bounding box.
export const endpointSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("free"), ...point.shape }),
  z.strictObject({
    kind: z.literal("attached"),
    objectId: z.uuid(),
    anchorX: finite.min(0).max(1).default(0.5),
    anchorY: finite.min(0).max(1).default(0.5),
  }),
]);
export const connectorSchema = z.strictObject({
  ...base,
  type: z.literal("connector"),
  start: endpointSchema,
  end: endpointSchema,
  arrowStyle: z.enum(["none", "end", "both"]).default("end"),
  strokeColor: color.default("#222222"),
  strokeWidth: finite.positive().max(32).default(2),
});
export const boardObjectSchema = z.discriminatedUnion("type", [
  stickyNoteSchema, textSchema, shapeSchema, connectorSchema, stickerSchema,
]);
export const boardDocumentSchema = z.strictObject({
  schemaVersion: z.literal(1),
  boardId: z.uuid(),
  objects: z.array(boardObjectSchema).max(10_000),
}).superRefine((board, ctx) => {
  const objects = new Map(board.objects.map((object) => [object.id, object]));
  const seen = new Set<string>();
  const groupSizes=new Map<string,number>();
  for(const object of board.objects)if(object.groupId)groupSizes.set(object.groupId,(groupSizes.get(object.groupId)??0)+1);
  if([...groupSizes.values()].some(size=>size>1000))ctx.addIssue({code:"custom",path:["objects"],message:"Groups support at most 1,000 objects."});
  board.objects.forEach((object, index) => {
    if (seen.has(object.id)) {
      ctx.addIssue({ code: "custom", path: ["objects", index, "id"], message: "Duplicate object ID" });
    }
    seen.add(object.id);
    if (object.type !== "connector") return;
    for (const side of ["start", "end"] as const) {
      const endpoint = object[side];
      if (endpoint.kind !== "attached") continue;
      const target = objects.get(endpoint.objectId);
      if (!target || target.type === "connector") {
        ctx.addIssue({ code: "custom", path: ["objects", index, side, "objectId"], message: "Attachment must reference a non-connector on this board" });
      }
    }
  });
});

export type StickyNote = z.output<typeof stickyNoteSchema>;
export type TextObject = z.output<typeof textSchema>;
export type ShapeObject = z.output<typeof shapeSchema>;
export type Connector = z.output<typeof connectorSchema>;
export type ConnectorEndpoint = z.output<typeof endpointSchema>;
export type BoardObject = z.output<typeof boardObjectSchema>;
export type BoardDocument = z.output<typeof boardDocumentSchema>;

/** Resolve attachment geometry after movement, resizing, or rotation. */
export function resolveEndpoint(endpoint: ConnectorEndpoint, objects: readonly BoardObject[]) {
  if (endpoint.kind === "free") return { x: endpoint.x, y: endpoint.y };
  const target = objects.find((object) => object.id === endpoint.objectId && object.type !== "connector");
  if (!target) return null; // Concurrent deletion: hide the dangling connector.
  const radians = target.rotation * Math.PI / 180;
  const anchor = target.type === "shape" ? shapeAnchor(target,endpoint.anchorX,endpoint.anchorY) : { x:endpoint.anchorX*target.width,y:endpoint.anchorY*target.height };
  const dx = anchor.x;
  const dy = anchor.y;
  return {
    x: target.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: target.y + dx * Math.sin(radians) + dy * Math.cos(radians),
  };
}
