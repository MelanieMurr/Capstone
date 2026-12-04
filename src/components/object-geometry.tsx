"use client";
import { useState } from "react";
import { Effect } from "effect";
import type { BoardObject } from "../lib/board/model";

type Field = "x" | "y" | "width" | "height" | "rotation" | "zIndex";
export function formatGeometry(value: number, field: Field) {
  const digits = field === "x" || field === "y" ? 1 : field === "width" || field === "height" ? 2 : null;
  if (digits === null) return String(value);
  return new Intl.NumberFormat("en-US", { useGrouping: false, maximumFractionDigits: digits, signDisplay: "auto" }).format(Math.abs(value) < (digits === 1 ? 0.05 : 0.005) ? 0 : value);
}
export function geometryEdit(text: string, source: number, current: number, field: Field) {
  return Effect.try({ try: () => {
    if (source !== current) throw new Error("This value changed elsewhere. Review it and edit again.");
    // Focusing, collapsing, or re-entering the displayed value never rounds stored data.
    if (text === formatGeometry(current, field)) return null;
    if (!text.trim() || !Number.isFinite(Number(text))) throw new Error("Enter a valid number.");
    if ((field === "x" || field === "y") && !/^-?\d+(?:\.\d?)?$/.test(text)) throw new Error("Use up to one decimal place for X and Y.");
    if ((field === "width" || field === "height") && (Number(text) <= 0 || Number(text) > 100000)) throw new Error("Use a positive dimension up to 100,000.");
    return Number(text);
  }, catch: error => error instanceof Error ? error : new Error("Could not edit this value.") });
}
function GeometryInput({ field, value, onChange, onError }: { field: Field; value: number; onChange: (value: number) => void; onError: (message: string) => void }) {
  const [draft, setDraft] = useState<{ text: string; source: number } | null>(null);
  const coordinate = field === "x" || field === "y";
  const finish = () => {
    if (!draft) return;
    Effect.runSync(Effect.match(geometryEdit(draft.text, draft.source, value, field), {
      onSuccess: next => { if (next !== null) onChange(next); }, onFailure: error => onError(error.message),
    }));
    setDraft(null);
  };
  return <label className="field">{field === "zIndex" ? "Z-index" : field}<input type="number" aria-label={field} step={coordinate ? "0.1" : field === "zIndex" ? "1" : "any"}
    value={draft && draft.source === value ? draft.text : formatGeometry(value, field)}
    onFocus={() => setDraft({ text: formatGeometry(value, field), source: value })}
    onChange={event => {
      const text = event.target.value;
      if (coordinate && !/^-?\d*(?:\.\d?)?$/.test(text)) { onError("Use up to one decimal place for X and Y."); return; }
      setDraft(previous => ({ text, source: previous?.source ?? value }));
    }} onBlur={finish} onKeyDown={event => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); }
      if (event.key === "Escape") { event.preventDefault(); setDraft(null); }
    }} /></label>;
}
export default function ObjectGeometry({ object, onChange, onError }: { object: BoardObject; onChange: (patch: Record<string, unknown>) => void; onError: (message: string) => void }) {
  if (object.type === "connector") return null;
  return <details className="object-geometry" key={object.id}><summary>Edit Object</summary><div className="field-grid">
    {(["x", "y", "width", "height", "rotation", "zIndex"] as const).map(field => <GeometryInput key={`${object.id}:${field}`} field={field} value={object[field]} onChange={value => onChange({ [field]: value })} onError={onError} />)}
  </div></details>;
}
