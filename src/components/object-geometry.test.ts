import { describe,it,expect } from "vitest";
import { Effect } from "effect";
import { formatGeometry,geometryEdit } from "./object-geometry";
describe("geometry display and editing",()=>{
 it("shows at most one coordinate decimal, including negatives and near zero",()=>{
  expect(formatGeometry(922.98374964,"x")).toBe("923");expect(formatGeometry(595.212180205,"y")).toBe("595.2");expect(formatGeometry(-12.36,"x")).toBe("-12.4");expect(formatGeometry(-0.001,"y")).toBe("0");
 });
 it("preserves full precision on unchanged focus/blur and formats dimensions separately",()=>{
  const value=595.212180205;expect(Effect.runSync(geometryEdit(formatGeometry(value,"y"),value,value,"y"))).toBeNull();expect(formatGeometry(value,"width")).toBe("595.21");
 });
 it("preserves unchanged two-decimal dimensions and rejects invalid sizes",()=>{
  expect(Effect.runSync(geometryEdit("595.21",595.212180205,595.212180205,"width"))).toBeNull();
  expect(()=>Effect.runSync(geometryEdit("0",200,200,"width"))).toThrow();expect(()=>Effect.runSync(geometryEdit("-20",160,160,"height"))).toThrow();
 });
 it("commits actual edits, rejects stale edits and disallows extra coordinate decimals",()=>{
  expect(Effect.runSync(geometryEdit("12.3",12.345,12.345,"x"))).toBeNull();
  expect(Effect.runSync(geometryEdit("13.2",12.345,12.345,"x"))).toBe(13.2);
  expect(()=>Effect.runSync(geometryEdit("13.25",12,12,"x"))).toThrow();expect(()=>Effect.runSync(geometryEdit("14",12,13,"y"))).toThrow();expect(()=>Effect.runSync(geometryEdit("",12,12,"x"))).toThrow();
 });
});
