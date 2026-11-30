import type { ShapeObject } from "./model";
export const shapeTypes=["rectangle","ellipse","circle","triangle","rhombus","pentagon"] as const;
export type ShapeType=typeof shapeTypes[number];
export const shapeNames:Record<ShapeType,string>={rectangle:"Rectangle",ellipse:"Ellipse",circle:"Circle",triangle:"Triangle",rhombus:"Rhombus (diamond)",pentagon:"Pentagon"};
export function polygon(type:ShapeType):[number,number][]|null {
 return type==="triangle"?[[.5,0],[1,1],[0,1]]:type==="rhombus"?[[.5,0],[1,.5],[.5,1],[0,.5]]:type==="pentagon"?[[.5,0],[1,.382],[.809,1],[.191,1],[0,.382]]:null;
}
export function shapeClip(shape:ShapeObject) {
 const points=polygon(shape.shapeType);
 return points?`polygon(${points.map(([x,y])=>`${x*100}% ${y*100}%`).join(",")})`:shape.shapeType==="circle"?`circle(${Math.min(shape.width,shape.height)/2}px at 50% 50%)`:shape.shapeType==="ellipse"?"ellipse(50% 50% at 50% 50%)":"none";
}
/** Project a bounding-box attachment onto the actual visible outline. */
export function shapeAnchor(shape:ShapeObject,anchorX:number,anchorY:number) {
 const cx=shape.width/2,cy=shape.height/2,dx=(anchorX-.5)*shape.width,dy=(anchorY-.5)*shape.height;
 if(!dx&&!dy)return {x:cx,y:cy};
 if(shape.shapeType==="ellipse"||shape.shapeType==="circle"){
  const rx=shape.shapeType==="circle"?Math.min(cx,cy):cx,ry=shape.shapeType==="circle"?Math.min(cx,cy):cy;
  const t=1/Math.hypot(dx/rx,dy/ry);return {x:cx+dx*t,y:cy+dy*t};
 }
 const points=polygon(shape.shapeType);if(!points)return{x:anchorX*shape.width,y:anchorY*shape.height};
 let nearest=Infinity;
 for(let i=0;i<points.length;i++){
  const a=points[i]!,b=points[(i+1)%points.length]!,ax=a[0]*shape.width,ay=a[1]*shape.height,ex=(b[0]-a[0])*shape.width,ey=(b[1]-a[1])*shape.height;
  const cross=dx*ey-dy*ex;if(Math.abs(cross)<1e-9)continue;
  const t=((ax-cx)*ey-(ay-cy)*ex)/cross,u=((ax-cx)*dy-(ay-cy)*dx)/cross;
  if(t>=0&&u>=-1e-8&&u<=1+1e-8)nearest=Math.min(nearest,t);
 }
 return Number.isFinite(nearest)?{x:cx+dx*nearest,y:cy+dy*nearest}:{x:cx,y:cy};
}
export function shapeTextBox(shape:ShapeObject) {
 const w=shape.width,h=shape.height,t=shape.shapeType;
 const factor=t==="ellipse"||t==="circle"?Math.SQRT1_2:t==="triangle"?.5:t==="rhombus"?.5:t==="pentagon"?.65:1;
 const size=t==="circle"?Math.min(w,h):null;
 const width=Math.max(1,(size??w)*factor-8-shape.borderWidth),height=Math.max(1,(size??h)*(t==="triangle"?.4:t==="pentagon"?.45:factor)-8-shape.borderWidth);
 return{x:(w-width)/2,y:(t==="triangle"?h*.7:t==="pentagon"?h*.56:h/2)-height/2,width,height};
}
