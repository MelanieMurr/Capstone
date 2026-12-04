import { describe,it,expect } from "vitest";
import { cursorFrame,shouldSnapCursor } from "./cursor-motion";
describe("bounded cursor motion",()=>{
 it("interpolates from the last displayed point and stops at the target",()=>{
  const a={x:0,y:0},b={x:100,y:-40};
  expect(cursorFrame(a,b,0)).toEqual(a);expect(cursorFrame(a,b,60).x).toBeGreaterThan(50);
  expect(cursorFrame(a,b,120)).toEqual(b);expect(cursorFrame(a,b,10000)).toEqual(b);
  const interrupted=cursorFrame(a,b,35),c={x:-20,y:80};
  expect(cursorFrame(interrupted,c,0)).toEqual(interrupted);expect(cursorFrame(interrupted,c,120)).toEqual(c);
 });
 it("snaps on reduced motion, long gaps, and teleports",()=>{
  const a={x:0,y:0};expect(shouldSnapCursor(a,{x:20,y:40},100,false)).toBe(false);
  expect(shouldSnapCursor(a,a,100,true)).toBe(true);expect(shouldSnapCursor(a,a,3500,false)).toBe(true);expect(shouldSnapCursor(a,{x:2000,y:0},10,false)).toBe(true);
 });
});
