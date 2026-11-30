import { z } from "zod";
export const appearanceSchema = z.strictObject({ theme:z.enum(["light","dark","system"]), background:z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable() });
export type Appearance = z.infer<typeof appearanceSchema>;
export const defaultAppearance:Appearance={theme:"system",background:null};
export function luminance(hex:string) {
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return rgb[0]!*0.2126+rgb[1]!*0.7152+rgb[2]!*0.0722;
}
export function readableColor(foreground:string,background:string,minimum=4.5) {
  const a=luminance(foreground),b=luminance(background);
  if((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)>=minimum)return foreground;
  return b>0.179?"#000000":"#ffffff";
}
