"use client";
import { useEffect, useRef, useState } from "react";
import { Effect } from "effect";
import { Arrow, Group, Layer, Stage } from "react-konva";
import { readableColor } from "../lib/appearance/model";
import { resolveEndpoint } from "../lib/board/model";
import type { BoardDocument } from "../lib/board/model";

// Konva draws connectors below the world. Each DOM object owns both its surface
// and its text so another object can never separate the two in the z-order.
export default function BoardCanvas({ board, pan, zoom, selected, onError, background = "#f8faf6" }: {
  background?:string;
  board: BoardDocument; pan: { x: number; y: number }; zoom: number;
  selected: readonly string[]; onError: (message: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  useEffect(() => {
    let observer: ResizeObserver | undefined;
    Effect.runSync(Effect.match(Effect.try({ try: () => {
      observer = new ResizeObserver(([entry]) => { if (entry) setSize({ width: Math.max(1, entry.contentRect.width), height: Math.max(1, entry.contentRect.height) }); });
      if (host.current) observer.observe(host.current);
    }, catch: () => new Error("Could not measure the canvas.") }), { onSuccess: () => {}, onFailure: (error) => onError(error.message) }));
    return () => { observer?.disconnect(); };
  }, [onError]);
  const selectedIds = new Set(selected);
  return <div ref={host} className="konva-surface" aria-hidden="true" data-testid="board-renderer" data-renderer="react-konva">
    <Stage width={size.width} height={size.height} listening={false}>
      <Layer><Group x={pan.x} y={pan.y} scaleX={zoom} scaleY={zoom}>
        {board.objects.filter((item) => item.type === "connector").map((item) => {
          const start = resolveEndpoint(item.start, board.objects), end = resolveEndpoint(item.end, board.objects);
          return start && end ? <Arrow key={item.id} points={[start.x, start.y, end.x, end.y]} fill={readableColor(item.strokeColor,background,3)} stroke={selectedIds.has(item.id) ? readableColor("#277d67",background,3) : readableColor(item.strokeColor,background,3)} strokeWidth={item.strokeWidth} pointerLength={8} pointerWidth={8} pointerAtBeginning={item.arrowStyle === "both"} pointerAtEnding={item.arrowStyle !== "none"} /> : null;
        })}

      </Group></Layer>
    </Stage>
  </div>;
}
