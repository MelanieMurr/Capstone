import { Effect } from "effect";
import * as Y from "yjs";
import { z } from "zod";
import { enforceBoardRules, BoardRuleError, normalizeGroups } from "../board/groups.ts";
import { highlightSchema } from "../board/highlight-model.ts";
import { boardDocumentSchema, boardObjectSchema } from "../board/model.ts";
import type { BoardDocument, BoardObject } from "../board/model.ts";

export const changeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("create"), object: boardObjectSchema }),
  z.strictObject({ kind: z.literal("patch"), id: z.uuid(), patch: z.record(z.string(), z.unknown()) }),
  z.strictObject({ kind: z.literal("delete"), id: z.uuid() }),
  z.strictObject({kind:z.literal("highlight"),id:z.uuid(),highlightId:z.uuid(),value:highlightSchema.nullable()}),
]);
export type Change = z.infer<typeof changeSchema>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const safe = <A>(work: () => A) => Effect.try({ try: work, catch: cause => cause instanceof BoardRuleError ? cause : new Error("Invalid shared-board operation.") });

function clean(boardId: string, objects: BoardObject[]): BoardDocument {
  const targets = new Set(objects.filter((o) => o.type !== "connector").map((o) => o.id));
  return boardDocumentSchema.parse({ schemaVersion: 1, boardId, objects: normalizeGroups(objects.filter((o) => o.type !== "connector" ||
    [o.start, o.end].every((end) => end.kind === "free" || targets.has(end.objectId)))) });
}
function rawObjects(doc: Y.Doc): BoardObject[] {
  return [...doc.getMap<Y.Map<unknown>>("objects")].map(([id, map]) => {
    if (!(map instanceof Y.Map) || map.get("id") !== id) throw new Error("Invalid shared object.");
    const raw=map.toJSON();
    const highlights=[...map.entries()].filter(([key])=>key.startsWith("highlight:")).map(([key,value])=>{const h=highlightSchema.parse(value);if(key!==`highlight:${h.id}`)throw new Error("Invalid highlight identity.");return h;});
    for(const key of Object.keys(raw))if(key.startsWith("highlight:"))delete raw[key];
    if(highlights.length)raw.highlights=highlights.sort((a,b)=>a.id.localeCompare(b.id));
    return boardObjectSchema.parse(raw);
  }).sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
}
export const readBoard = (doc: Y.Doc, boardId: string) => safe(() => clean(boardId, rawObjects(doc)));

// Compare the snapshot that an operation STARTED with to its proposed result.
// Do not compare a stale result with a newer remote snapshot.
export const changesBetween = (before: BoardDocument, after: BoardDocument) => safe(() => {
  boardDocumentSchema.parse(before); boardDocumentSchema.parse(after);
  if (before.boardId !== after.boardId) throw new Error("Board mismatch.");
  const old = new Map(before.objects.map((o) => [o.id, o]));
  const next = new Map(after.objects.map((o) => [o.id, o]));
  const changes: Change[] = [];
  for (const id of old.keys()) if (!next.has(id)) changes.push({ kind: "delete", id });
  for (const object of after.objects) {
    const previous = old.get(object.id);
    if (!previous) { changes.push({ kind: "create", object }); continue; }
    if (previous.type !== object.type) throw new Error("Object types are immutable.");
    if("highlights" in object || "highlights" in previous){
      const before=new Map(("highlights" in previous?previous.highlights??[]:[]).map(h=>[h.id,h]));
      const after=new Map(("highlights" in object?object.highlights??[]:[]).map(h=>[h.id,h]));
      for(const id of before.keys())if(!after.has(id))changes.push({kind:"highlight",id:object.id,highlightId:id,value:null});
      for(const [id,h] of after)if(!same(before.get(id),h))changes.push({kind:"highlight",id:object.id,highlightId:id,value:h});
    }
    const patch = Object.fromEntries(Object.entries(object).filter(([key, value]) => key !== "id" && key !== "type" && key !== "highlights" && !same(value, previous[key as keyof BoardObject])));
    if (Object.keys(patch).length) changes.push({ kind: "patch", id: object.id, patch });
  }
  return changes;
});

// This also supplies the browser's optimistic preview while a request is pending.
export const projectChanges = (board: BoardDocument, input: Change[]) => safe(() => {
  const changes = z.array(changeSchema).max(2000).parse(input);
  const objects = new Map(board.objects.map((o) => [o.id, o]));
  for (const change of changes) {
    if (change.kind === "delete") objects.delete(change.id);
    else if (change.kind === "create") {
      if (objects.has(change.object.id)) throw new Error("Duplicate object ID.");
      objects.set(change.object.id, change.object);
    } else if(change.kind==="highlight") {
      const previous=objects.get(change.id);
      if(!previous)continue;
      if(!("text" in previous||"content" in previous))throw new Error("This object cannot be highlighted.");
      if(change.value&&change.value.id!==change.highlightId)throw new Error("Invalid highlight identity.");
      const highlights=(previous.highlights??[]).filter(h=>h.id!==change.highlightId);
      if(change.value)highlights.push(change.value);
      objects.set(change.id,boardObjectSchema.parse({...previous,highlights:highlights.sort((a,b)=>a.id.localeCompare(b.id))}));
    } else {
      if ("highlights" in change.patch)throw new Error("Use range operations for highlights.");
      if ("id" in change.patch || "type" in change.patch) throw new Error("Immutable identity.");
      const previous = objects.get(change.id);
      // A late edit must not resurrect an object another user deleted.
      if (previous) objects.set(change.id, boardObjectSchema.parse({ ...previous, ...change.patch }));
    }
  }
  const next=clean(board.boardId, [...objects.values()]);
  enforceBoardRules(board,next);
  return next;
});

export const writeBoard = (doc: Y.Doc, next: BoardDocument, origin: unknown) => safe(() => {
  boardDocumentSchema.parse(next);
  const metadata = doc.getMap("board");
  if (metadata.has("boardId") && metadata.get("boardId") !== next.boardId) throw new Error("Board mismatch.");
  const objects = doc.getMap<Y.Map<unknown>>("objects");
  const ids = new Set(next.objects.map((o) => o.id));
  doc.transact(() => {
    if (metadata.get("boardId") !== next.boardId) metadata.set("boardId", next.boardId);
    if (metadata.get("schemaVersion") !== 1) metadata.set("schemaVersion", 1);
    for (const id of objects.keys()) if (!ids.has(id)) objects.delete(id);
    for (const object of next.objects) {
      let map = objects.get(object.id);
      if (!map) { map = new Y.Map<unknown>(); objects.set(object.id, map); }
      for(const key of ["groupId","locked","fontSize","textColor","fontWeight","textAlign"])if(!(key in object)&&map.has(key))map.delete(key);
      const highlights="highlights" in object?object.highlights??[]:[];
      const keys=new Set(highlights.map(h=>`highlight:${h.id}`));
      for(const key of map.keys())if(key.startsWith("highlight:")&&!keys.has(key))map.delete(key);
      // Highlight entries have independent Y.Map keys so remote ranges survive undo.
      for(const h of highlights)if(!same(map.get(`highlight:${h.id}`),h))map.set(`highlight:${h.id}`,h);
      for (const [key, value] of Object.entries(object)) if(key!=="highlights" && !same(map.get(key), value)) map.set(key, value);
    }
  }, origin);
});

export const applyChanges = (doc: Y.Doc, boardId: string, changes: Change[], origin: unknown) => Effect.gen(function* () {
  const before = yield* readBoard(doc, boardId);
  const next = yield* projectChanges(before, changes);
  yield* writeBoard(doc, next, origin);
  return next;
});
