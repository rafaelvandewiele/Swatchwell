import {levisArticlePath} from "./fashion-article.ts";
export type LevisPhoto={key:string;article:string;view:string;width:number;height:number};
// Only the observed Belgian men's denim gallery, not review images, swatch
// presets, generated URLs or colour-agnostic campaign/video thumbnails.
export function levisPhotoAsset(url:URL):LevisPhoto|null{
  if(url.hostname!=="lscoglobal.scene7.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const match=url.pathname.match(/^\/is\/image\/lscoglobal\/MB_([A-Z0-9]{5})-([A-Z0-9]{4})_LSE_CM_(DA|D1|BV|SV|FV)$/);
  if(!match)return null;
  const policy={fit:"crop,1",fmt:"jpeg",op_usm:"0.6,0.6,8",qlt:"70",resMode:"sharp2"};
  const keys=[...url.searchParams.keys()];
  if(keys.length!==7||keys.some(key=>url.searchParams.getAll(key).length!==1||!(Object.hasOwn(policy,key)||key==="wid"||key==="hei")))return null;
  if(Object.entries(policy).some(([key,value])=>url.searchParams.get(key)!==value))return null;
  const width=url.searchParams.get("wid")??"",height=url.searchParams.get("hei")??"";
  if(![width,height].every(value=>/^[1-9]\d{0,3}$/.test(value)&&Number(value)<=5760))return null;
  // Crop aspect ratio is content-affecting. A square rendition is not the
  // same presentation as a portrait, even when it uses the same source file.
  const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
  const w=Number(width),h=Number(height),divisor=gcd(w,h);
  const key=new URL(url.href);key.searchParams.delete("wid");key.searchParams.delete("hei");key.searchParams.sort();
  return {key:key.href+"#"+w/divisor+":"+h/divisor,article:match[1]+match[2],view:match[3],width:w,height:h};
}
export function levisPagePhotoAsset(url:URL,page:URL):LevisPhoto|null{
  const article=levisArticlePath(page)?.split("/").pop();
  if(!article||[...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  const asset=levisPhotoAsset(url);
  return asset?.article===article?asset:null;
}
// Individually observed descriptions for the audited black 501 article.
// D1 shows the complete trousers on a person; no model-free view was found.
export function levisPublishedPhotoLabel(url:URL,page:URL):string{
  const asset=levisPagePhotoAsset(url,page);
  if(asset?.article!=="005010165")return "";
  return asset.view==="D1"||asset.view==="FV"?"on model front view":asset.view==="BV"?"on model back view":asset.view==="SV"?"on model side view":"on model lifestyle";
}
