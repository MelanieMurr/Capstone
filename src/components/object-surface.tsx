import type { BoardObject } from "../lib/board/model";
import { polygon } from "../lib/board/shapes";
import { stickerAsset } from "../lib/board/stickers";
/** Each surface shares its parent's stacking context with its label. */
export default function ObjectSurface({object:o}:{object:BoardObject}) {
 if(o.type==="sticker")return <span className="object-sticker" style={{fontSize:Math.min(o.width,o.height)*.72}} aria-hidden="true">{stickerAsset(o.assetId).glyph}</span>;
 if(o.type==="sticky-note")return <div className="note-surface" style={{background:o.backgroundColor}} aria-hidden="true"><i/></div>;
 if(o.type!=="shape")return null;
 const points=polygon(o.shapeType), inset=o.borderWidth/2;
 return <svg className="object-surface" width={o.width} height={o.height} viewBox={`0 0 ${o.width} ${o.height}`} aria-hidden="true" overflow="visible">
 <g fill={o.fill} stroke={o.borderColor} strokeWidth={o.borderWidth}>{points?<polygon points={points.map(([x,y])=>`${x*o.width},${y*o.height}`).join(" ")}/>:o.shapeType==="ellipse"||o.shapeType==="circle"?<ellipse cx={o.width/2} cy={o.height/2} rx={Math.max(.5,(o.shapeType==="circle"?Math.min(o.width,o.height):o.width)/2-inset)} ry={Math.max(.5,(o.shapeType==="circle"?Math.min(o.width,o.height):o.height)/2-inset)}/>:<rect x={inset} y={inset} width={Math.max(1,o.width-o.borderWidth)} height={Math.max(1,o.height-o.borderWidth)}/>}</g></svg>;
}
