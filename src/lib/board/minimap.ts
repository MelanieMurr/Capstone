import { Effect } from "effect";
import { resolveEndpoint } from "./model.ts";
import type { BoardDocument,BoardObject } from "./model.ts";
import type { Viewport } from "./viewport";
export type Bounds={x:number;y:number;width:number;height:number};
export function objectBounds(item:BoardObject,objects:Map<string,BoardObject>):Bounds {
 const angle=item.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const points=item.type==="connector"?[item.start,item.end].map(end=>resolveEndpoint(end,end.kind==="attached"?[objects.get(end.objectId)!].filter(Boolean):[])).filter(p=>!!p):[[0,0],[item.width,0],[item.width,item.height],[0,item.height]].map(([x,y])=>({x:item.x+x!*c-y!*s,y:item.y+x!*s+y!*c}));
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 return points.length?{x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)}:{x:0,y:0,width:0,height:0};
}
function union(rects:Bounds[]):Bounds{
 if(!rects.length)return{x:0,y:0,width:800,height:600};
 let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
 for(const r of rects){x=Math.min(x,r.x);y=Math.min(y,r.y);right=Math.max(right,r.x+r.width);bottom=Math.max(bottom,r.y+r.height);}
 return {x,y,width:Math.max(1,right-x),height:Math.max(1,bottom-y)};
}
export const boardBounds=(board:BoardDocument)=>Effect.sync(()=>{const objects=new Map(board.objects.map(o=>[o.id,o]));return union(board.objects.map(o=>objectBounds(o,objects)));});
export const minimapLayout=(board:BoardDocument,viewport:Viewport,size:{width:number;height:number})=>Effect.gen(function*(){
 const content=yield* boardBounds(board);
 const visible={x:-viewport.x/viewport.scale,y:-viewport.y/viewport.scale,width:size.width/viewport.scale,height:size.height/viewport.scale};
 const all=union([content,visible]);const padding=Math.max(all.width,all.height)*.05+1;
 const bounds={x:all.x-padding,y:all.y-padding,width:all.width+padding*2,height:all.height+padding*2};
 const objects=new Map(board.objects.map(o=>[o.id,o])),cells=new Set<string>();
 for(const item of board.objects){const r=objectBounds(item,objects),x=Math.floor((r.x+r.width/2-bounds.x)/bounds.width*48),y=Math.floor((r.y+r.height/2-bounds.y)/bounds.height*32);cells.add(`${x},${y}`);}
 return{bounds,content,visible,items:board.objects.length<=500?board.objects.map(o=>objectBounds(o,objects)):[],cells:[...cells].map(v=>v.split(",").map(Number))};
});
export const fitContent=(board:BoardDocument,size:{width:number;height:number})=>Effect.gen(function*(){
 const b=yield* boardBounds(board);const scale=Math.max(.25,Math.min(2,(Math.max(1,size.width-80))/b.width,(Math.max(1,size.height-140))/b.height));
 return{x:size.width/2-(b.x+b.width/2)*scale,y:size.height/2-(b.y+b.height/2)*scale,scale};
});
