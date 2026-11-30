"use client";
import { useEffect,useMemo,useRef,useState } from "react";
import type { RefObject } from "react";
import { Effect } from "effect";
import { fitContent,minimapLayout } from "../lib/board/minimap";
import type { BoardDocument } from "../lib/board/model";
import type { Viewport } from "../lib/board/viewport";
export default function CanvasMinimap({board,viewport,host,onNavigate}:{board:BoardDocument;viewport:Viewport;host:RefObject<HTMLDivElement|null>;onNavigate:(v:Viewport)=>void}){
 const [notice,setNotice]=useState("");
 const [size,setSize]=useState({width:1,height:1}),[visible,setVisible]=useState(true),[dragging,setDragging]=useState(false);
 const drag=useRef<{pointerId:number;bounds:{x:number;y:number;width:number;height:number};cells:number[][];items:{x:number;y:number;width:number;height:number}[]}|null>(null);
 useEffect(()=>{const element=host.current;if(!element)return;const measure=()=>setSize({width:element.clientWidth,height:element.clientHeight});measure();const observer=new ResizeObserver(measure);observer.observe(element);return()=>observer.disconnect();},[host]);
 const model=useMemo(()=>Effect.runSync(minimapLayout(board,viewport,size)),[board,viewport,size]);
 const bounds=dragging&&drag.current?drag.current.bounds:model.bounds;
 function navigate(event:React.PointerEvent<SVGSVGElement>){
  const rect=event.currentTarget.getBoundingClientRect();const b=drag.current?.bounds??bounds;
  Effect.runSync(Effect.sync(()=>onNavigate({...viewport,x:size.width/2-(b.x+Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))*b.width)*viewport.scale,y:size.height/2-(b.y+Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))*b.height)*viewport.scale})));
 }
 function fit(){const next=Effect.runSync(fitContent(board,size));onNavigate(next);setNotice(next.scale===.25?"Minimum zoom reached; use the overview to explore distant content.":"");}
 const rect=(r:typeof model.visible)=>({x:(r.x-bounds.x)/bounds.width*192,y:(r.y-bounds.y)/bounds.height*128,width:r.width/bounds.width*192,height:r.height/bounds.height*128});
 return <section className="canvas-minimap" aria-label="Canvas minimap" onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <div><button className="button" aria-expanded={visible} onClick={()=>setVisible(v=>!v)}>{visible?"Hide minimap":"Show minimap"}</button><button className="button" onClick={fit}>Fit content</button></div>
  {visible&&<><svg role="application" aria-label="Navigate board overview; use arrow keys to pan, Home to fit content" tabIndex={0} viewBox="0 0 192 128" preserveAspectRatio="none"
   onPointerDown={e=>{e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);drag.current={pointerId:e.pointerId,bounds,cells:model.cells,items:model.items};setDragging(true);navigate(e);}}
   onPointerMove={e=>{if(drag.current?.pointerId===e.pointerId)navigate(e);}}
   onPointerUp={e=>{drag.current=null;setDragging(false);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
   onPointerCancel={()=>{drag.current=null;setDragging(false);}}
   onLostPointerCapture={()=>{drag.current=null;setDragging(false);}}
   onKeyDown={e=>{const delta={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key];if(delta){e.preventDefault();onNavigate({...viewport,x:viewport.x+delta[0]!,y:viewport.y+delta[1]!});}else if(e.key==="Home"){e.preventDefault();fit();}}}>
   <title>Board overview and current viewport</title>
   {(dragging&&drag.current?drag.current.items:model.items).length ? (dragging&&drag.current?drag.current.items:model.items).map((item,i)=><rect key={i} {...rect(item)} width={Math.max(1,rect(item).width)} height={Math.max(1,rect(item).height)} fill="var(--muted)" />) :
<path d={(dragging&&drag.current?drag.current.cells:model.cells).map(([x,y])=>`M${x!*4},${y!*4}h4v4h-4z`).join("")} fill="var(--muted)" /> }
   <rect {...rect(model.visible)} className="minimap-viewport" />
  </svg><small>{board.objects.length} objects · drag or use arrow keys</small></>}
 {notice&&<small role="status">{notice}</small>}
 </section>;
}
