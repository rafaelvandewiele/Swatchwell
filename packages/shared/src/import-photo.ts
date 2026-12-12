// Shared bounds for automatically imported product photos. These limits do
// not apply to a user's manually selected photo. A dimension probe cannot
// establish visual correctness or guarantee full decoding on every platform.
export type ImportedPhotoDimensions={width:number;height:number};
type EncodedProductPhoto={contentType:"image/jpeg"|"image/png"|"image/webp";base64:string};
const MAX_PHOTO_BYTES=2_000_000;
const MAX_PHOTO_BASE64=Math.ceil(MAX_PHOTO_BYTES/3)*4;
export function normalizeEncodedProductPhoto(value:unknown):EncodedProductPhoto|null{
  if(!value||typeof value!=="object")return null;
  const {contentType,base64}=value as Record<string,unknown>;
  if(contentType!=="image/jpeg"&&contentType!=="image/png"&&contentType!=="image/webp")return null;
  if(typeof base64!=="string"||!base64.length||base64.length>MAX_PHOTO_BASE64||base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return null;
  const padding=base64.endsWith("==")?2:base64.endsWith("=")?1:0;
  const bytes=base64.length/4*3-padding;
  return bytes>0&&bytes<=MAX_PHOTO_BYTES?{contentType,base64}:null;
}
export function fullSizeImportedPhotoDimensions(value:unknown):ImportedPhotoDimensions|undefined{
  if(!value||typeof value!=="object")return undefined;
  const {width,height}=value as Record<string,unknown>;
  return typeof width==="number"&&typeof height==="number"&&Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&
    Math.min(width,height)>=600&&Math.max(width,height)>=1000&&width<=12000&&height<=12000&&width*height<=32_000_000?{width,height}:undefined;
}
// Give the native platform only a bounded inline image, never a remote URL.
// A failed, late or undersized probe must not erase the product metadata.
export async function probeImportedProductPhoto(
  value:unknown,getSize:(uri:string)=>Promise<unknown>,timeoutMs=5000,
):Promise<{uri:string;dimensions:ImportedPhotoDimensions}|null>{
  const photo=normalizeEncodedProductPhoto(value);
  if(!photo)return null;
  const uri="data:"+photo.contentType+";base64,"+photo.base64;
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const dimensions=fullSizeImportedPhotoDimensions(await Promise.race([
      Promise.resolve().then(()=>getSize(uri)),
      new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),Math.max(1,Math.min(5000,timeoutMs)));}),
    ]));
    return dimensions?{uri,dimensions}:null;
  }catch{return null;}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
