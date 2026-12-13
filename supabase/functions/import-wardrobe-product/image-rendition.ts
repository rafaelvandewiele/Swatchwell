import {MIN_PHOTO_SHORT_SIDE,MIN_PHOTO_LONG_SIDE} from "./image-quality.ts";

// A URL's dimensions are only rendition hints. The encoded bytes must still
// pass the existing raster checks. Do not equate competing size selectors.
const axes=[['sw','width','w'],['sh','height','h']] as const;
function sizing(url:URL){
  const dimensions:(number|undefined)[]=[];
  const removable:string[]=[];
  let ambiguous=false,oversized=false,unresolved=false;
  for(const axis of axes){
    const entries=[...url.searchParams].filter(([key])=>(axis as readonly string[]).includes(key));
    if(entries.length>1){ambiguous=true;dimensions.push(undefined);continue;}
    if(!entries.length){dimensions.push(undefined);continue;}
    const [key,value]=entries[0];
    if(/^\d+$/.test(value)&&Number(value)>12000)oversized=true;
    if(!/^[1-9]\d{0,4}$/.test(value)||Number(value)>12000){unresolved=true;dimensions.push(undefined);continue;}
    dimensions.push(Number(value));removable.push(key);
  }
  return {width:dimensions[0],height:dimensions[1],removable,ambiguous,oversized,unresolved};
}
export function imageFilename(url:URL):string{
  const name=url.pathname.split('/').pop()??'';
  try{return decodeURIComponent(name).toLowerCase();}catch{return name.toLowerCase();}
}
export function imageIdentity(url:URL,sku?:string):string{
  const params=new URLSearchParams(url.search),size=sizing(url);
  if(!size.ambiguous&&!size.oversized)for(const key of size.removable)params.delete(key);
  params.sort();
  return (sku?imageFilename(url):url.origin+url.pathname)+'?'+params.toString();
}
export function imageResolution(url:URL):number{
  const size=sizing(url);
  return size.ambiguous||size.oversized?0:Math.max(size.width??0,size.height??0);
}
export function rejectedImageSizing(url:URL):boolean{
  const {width,height,ambiguous,oversized}=sizing(url);
  if(ambiguous||oversized)return true;
  if((width!==undefined&&width<MIN_PHOTO_SHORT_SIDE)||(height!==undefined&&height<MIN_PHOTO_SHORT_SIDE))return true;
  return width!==undefined&&height!==undefined&&Math.max(width,height)<MIN_PHOTO_LONG_SIDE;
}
export function explicitFullSizeRendition(url:URL):boolean{
  const size=sizing(url);
  return !size.unresolved&&size.removable.length>0&&!rejectedImageSizing(url);
}

export function invalidImageSizing(url:URL):boolean{
  const size=sizing(url);
  return size.ambiguous||size.oversized;
}
