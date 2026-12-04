import type { ShapeObject, StickyNote } from "./model";
import { shapeTextBox } from "./shapes";
import { readableColor } from "../appearance/model";

export type TextCard = StickyNote | ShapeObject;
export function noteTextBox(note: TextCard) {
  return note.type === "shape" ? shapeTextBox(note) : {
    x: 24, y: 27, width: Math.max(1, note.width - 48), height: Math.max(1, note.height - 42),
  };
}
/** Automatic contrast applies only to a legacy note with no chosen ink. */
export function noteInk(note: TextCard) {
  return note.textColor ?? readableColor("#4d5942", note.type === "sticky-note" ? note.backgroundColor : note.fill);
}
export function noteAlignment(note: TextCard) {
  return note.textAlign ?? (note.type === "shape" ? "center" : "left");
}
