import type { Point } from "../board/viewport";
export function cursorFrame(from:Point,to:Point,elapsed:number,duration=120):Point {
 const t=Math.min(1,Math.max(0,elapsed/duration)),ease=1-(1-t)**3;
 return {x:from.x+(to.x-from.x)*ease,y:from.y+(to.y-from.y)*ease};
}
export function shouldSnapCursor(from:Point,to:Point,gap:number,reduced:boolean){return reduced||gap>3000||Math.hypot(to.x-from.x,to.y-from.y)>1500;}
