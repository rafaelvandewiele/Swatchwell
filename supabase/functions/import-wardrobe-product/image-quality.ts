// Cheap, bounded header checks: no image decoder, extra dependency, or AI service.
// Dimensions are not proof of visual sharpness, but reject thumbnail-sized files.
export const MIN_PHOTO_EDGE = 300;
const MAX_PHOTO_EDGE = 6000;
const MAX_PHOTO_PIXELS = 24_000_000;
export type PhotoSize = { width: number; height: number };
const u16 = (b: Uint8Array, i: number) => b[i] * 256 + b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] + b[i + 1] * 256;
const u24le = (b: Uint8Array, i: number) => b[i] + b[i + 1] * 256 + b[i + 2] * 65536;
const u32 = (b: Uint8Array, i: number) => b[i] * 16777216 + b[i + 1] * 65536 + b[i + 2] * 256 + b[i + 3];
const u32le = (b: Uint8Array, i: number) => b[i] + b[i + 1] * 256 + b[i + 2] * 65536 + b[i + 3] * 16777216;
const tag = (b: Uint8Array, i: number, value: string) => i >= 0 && i + value.length <= b.length &&
  [...value].every((c, j) => b[i + j] === c.charCodeAt(0));

function jpegSize(b: Uint8Array): PhotoSize | null {
  if (b.length < 13 || b[0] !== 255 || b[1] !== 216 || b[b.length-2] !== 255 || b[b.length-1] !== 217) return null;
  let size: PhotoSize | null = null;
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i++] !== 255) return null;
    while (i < b.length && b[i] === 255) i++;
    if (i >= b.length) return null;
    const marker = b[i++];
    if (marker === 0xd9 || marker === 0 || marker === 0xd8) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (i + 2 > b.length) return null;
    const length = u16(b,i), end = i + length;
    if (length < 2 || end > b.length) return null;
    if (marker === 0xda) return size && length >= 6 && end < b.length - 2 ? size : null;
    // Very extreme JPEG compression can create a blurred/pixelated preview
    // even when a server advertises full-size dimensions. Reject a quantization
    // table whose every coefficient is at least 200 (e.g. quality 1).
    if (marker === 0xdb) {
      let p = i + 2;
      while (p < end) {
        const precision = b[p++] >> 4;
        if (precision > 1 || p + 64 * (precision + 1) > end) return null;
        let extreme = true;
        for (let k=0;k<64;k++,p+=precision+1) if ((precision ? u16(b,p) : b[p]) < 200) extreme = false;
        if (extreme) return null;
      }
    }
    const sof = marker >= 0xc0 && marker <= 0xcf && ![0xc4,0xc8,0xcc].includes(marker);
    if (sof) {
      if (length < 8 || b[i+7] === 0 || length !== 8 + 3*b[i+7]) return null;
      const next = {height:u16(b,i+3),width:u16(b,i+5)};
      if (size && (size.width!==next.width || size.height!==next.height)) return null;
      size=next;
    }
    i=end;
  }
  return null;
}

function pngSize(b: Uint8Array): PhotoSize | null {
  if (b.length < 45 || ![137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n) ||
      u32(b,8)!==13 || !tag(b,12,"IHDR")) return null;
  // Do not accept a signature-only or truncated IHDR pretending to be an image.
  let i=8, idat=false;
  while(i+12<=b.length){
    const length=u32(b,i),end=i+12+length;
    if(end>b.length)return null;
    if(tag(b,i+4,"IDAT")&&length>0)idat=true;
    if(tag(b,i+4,"IEND"))return length===0&&idat&&end===b.length?{width:u32(b,16),height:u32(b,20)}:null;
    i=end;
  }
  return null;
}

function webpSize(b: Uint8Array): PhotoSize | null {
  if (b.length < 20 || !tag(b,0,"RIFF") || !tag(b,8,"WEBP") || u32le(b,4)+8!==b.length) return null;
  let canvas: PhotoSize | null = null, pixels: PhotoSize | null = null;
  for(let i=12;i+8<=b.length;){
    const length=u32le(b,i+4),start=i+8,end=start+length,padded=end+(length%2);
    if(padded>b.length)return null;
    if(tag(b,i,"VP8X")){
      if(length!==10 || (b[start]&2)!==0)return null; // animated WebP is not a wardrobe still
      canvas={width:1+u24le(b,start+4),height:1+u24le(b,start+7)};
    }else if(tag(b,i,"VP8 ")&&length>=10){
      if((b[start]&1)!==0 || b[start+3]!==0x9d || b[start+4]!==1 || b[start+5]!==0x2a)return null;
      pixels={width:u16le(b,start+6)&0x3fff,height:u16le(b,start+8)&0x3fff};
    }else if(tag(b,i,"VP8L")&&length>=5&&b[start]===0x2f){
      if((b[start+4]&0xe0)!==0)return null;
      pixels={width:1+(b[start+1]|((b[start+2]&0x3f)<<8)),height:1+((b[start+2]>>6)|(b[start+3]<<2)|((b[start+4]&0x0f)<<10))};
    }
    i=padded;
  }
  return pixels&&(!canvas||(canvas.width===pixels.width&&canvas.height===pixels.height))?pixels:null;
}

export function inspectPhoto(bytes: Uint8Array, mime: string): PhotoSize | null {
  const size=mime==="image/jpeg"?jpegSize(bytes):mime==="image/png"?pngSize(bytes):mime==="image/webp"?webpSize(bytes):null;
  if(!size||Math.min(size.width,size.height)<MIN_PHOTO_EDGE||Math.max(size.width,size.height)>MAX_PHOTO_EDGE||
    size.width*size.height>MAX_PHOTO_PIXELS)return null;
  return size;
}

const sizeKeys=["sw","sh","width","height","w","h"] as const;
function numberParam(url:URL,key:string): number | undefined {
  const values=url.searchParams.getAll(key);
  if(values.length!==1||!/^\d{1,5}$/.test(values[0]))return undefined;
  return Number(values[0]);
}
export function demandwareImage(url:URL):boolean {
  return /^\/dw\/image\/v2\/[^/]+\/on\/demandware\.static\//i.test(url.pathname);
}
export function imageResolution(url:URL):number {
  const widths=["sw","width","w"].map(k=>numberParam(url,k)).filter((v):v is number=>v!==undefined);
  const heights=["sh","height","h"].map(k=>numberParam(url,k)).filter((v):v is number=>v!==undefined);
  const sizes=[...widths,...heights].filter(v=>v>0);
  // A 20-by-1200 strip is not a high-resolution product picture.
  return sizes.length?Math.min(...sizes):0;
}
export function imageQuality(url:URL):number {
  // q is a documented quality parameter on Demandware image URLs, and
  // quality/qlt are explicit image compression controls used by other CDNs.
  const values=(demandwareImage(url)?["q","quality","qlt"]:["quality","qlt"])
    .map(k=>numberParam(url,k)).filter((v):v is number=>v!==undefined&&v<=100);
  return values.length?Math.min(...values):80;
}
function hasBlur(url:URL):boolean {
  return ["blur","blurry","sblur","lqip"].some(k=>url.searchParams.has(k)&&
    !/^(?:0|false|off)$/i.test(url.searchParams.get(k)??""));
}
export function imageUrlUsable(url:URL):boolean {
  if(hasBlur(url)||imageQuality(url)<35)return false;
  return !sizeKeys.some(k=>{const value=numberParam(url,k);return value!==undefined&&value>0&&value<MIN_PHOTO_EDGE;});
}

// Only upgrade resizing/compression on an already published Demandware URL.
// Never construct a new asset, hostname, SKU, crop, overlay or format.
// https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-dynamic-imaging-url-structure.html
export function prepareImageUrl(url:URL):URL|null {
  if(imageUrlUsable(url))return url;
  if(!demandwareImage(url)||hasBlur(url)||
      ["cx","cy","cw","ch","oimg","ox","oy"].some(k=>url.searchParams.has(k))||
      url.searchParams.get("sm")==="cut")return null;
  // Demandware's documented q, sw and sh are the only rewritten parameters.
  // Unknown or signed transformations are left alone.
  if([...url.searchParams.keys()].some(k=>!["sw","sh","q","sfrm","sm","bgcolor","strip"].includes(k)))return null;
  if(["sw","sh","q"].some(k=>url.searchParams.has(k)&&numberParam(url,k)===undefined))return null;
  const upgraded=new URL(url.href);
  upgraded.searchParams.delete("sw");upgraded.searchParams.delete("sh");
  upgraded.searchParams.set("sw","1000");
  upgraded.searchParams.set("q","85");
  return imageUrlUsable(upgraded)?upgraded:null;
}
