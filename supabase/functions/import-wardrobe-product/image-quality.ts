// Inspect bounded encoded bytes, not a URL's claimed size or MIME alone.
// This is structural validation, not full raster decoding or visual recognition.
export type RasterInfo = { contentType: "image/jpeg"|"image/png"|"image/webp"; width: number; height: number };
export const MIN_PHOTO_SHORT_SIDE = 600;
export const MIN_PHOTO_LONG_SIDE = 1000;
const MAX_PIXELS = 32_000_000;
function info(contentType:RasterInfo["contentType"],width:number,height:number):RasterInfo|null{
  return Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&width<=12000&&height<=12000&&width*height<=MAX_PIXELS
    ?{contentType,width,height}:null;
}
export function inspectRasterImage(bytes:Uint8Array):RasterInfo|null{
  const n=bytes.length;
  const u16=(p:number)=>bytes[p]*256+bytes[p+1];
  const le16=(p:number)=>bytes[p]+bytes[p+1]*256;
  const u24le=(p:number)=>bytes[p]+bytes[p+1]*256+bytes[p+2]*65536;
  const u32=(p:number)=>bytes[p]*16777216+bytes[p+1]*65536+bytes[p+2]*256+bytes[p+3];
  const le32=(p:number)=>bytes[p]+bytes[p+1]*256+bytes[p+2]*65536+bytes[p+3]*16777216;
  const tag=(p:number,s:string)=>p+s.length<=n&&[...s].every((c,i)=>bytes[p+i]===c.charCodeAt(0));
  if(n>=12&&bytes[0]===255&&bytes[1]===216){
    if(bytes[n-2]!==255||bytes[n-1]!==217)return null;
    let size:RasterInfo|null=null,p=2;
    const sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    // Bound header iteration. APP segments may contain embedded tiny previews;
    // skip their entire declared length rather than searching for SOF bytes.
    for(let segment=0;segment<512&&p+4<=n;segment++){
      if(bytes[p++]!==255)return null;
      while(p<n&&bytes[p]===255)p++;
      if(p+3>n)return null;
      const marker=bytes[p++];
      if(marker===0||marker===216||marker===217||(marker>=208&&marker<=215))return null;
      const length=u16(p);
      if(length<2||p+length>n-2)return null;
      if(sof.has(marker)){
        if(size||length<11||bytes[p+2]!==8)return null;
        const components=bytes[p+7];
        if(components<1||components>4||length!==8+3*components)return null;
        size=info("image/jpeg",u16(p+5),u16(p+3));
        if(!size)return null;
      }
      if(marker===218){
        const components=bytes[p+2];
        return size&&components>=1&&components<=4&&length===6+2*components&&p+length<n-2?size:null;
      }
      p+=length;
    }
    return null;
  }
  if(n>=45&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)){
    if(u32(8)!==13||!tag(12,"IHDR"))return null;
    const size=info("image/png",u32(16),u32(20));
    if(!size)return null;
    let hasData=false,p=8;
    for(let chunk=0;chunk<4096&&p+12<=n;chunk++){
      const length=u32(p),end=p+12+length;
      if(end>n)return null;
      if(tag(p+4,"acTL")||tag(p+4,"fdAT"))return null;
      if(tag(p+4,"IDAT")&&length>0)hasData=true;
      if(tag(p+4,"IEND"))return hasData&&length===0&&end===n?size:null;
      p=end;
    }
    return null;
  }
  if(n>=26&&tag(0,"RIFF")&&tag(8,"WEBP")&&le32(4)+8===n){
    let canvas:RasterInfo|null=null,size:RasterInfo|null=null,p=12;
    for(let chunk=0;chunk<256&&p+8<=n;chunk++){
      const length=le32(p+4),start=p+8,end=start+length;
      if(end+(length&1)>n)return null;
      if(tag(p,"ANIM")||tag(p,"ANMF"))return null;
      if(tag(p,"VP8X")){
        if(p!==12||length!==10||(bytes[start]&2)!==0)return null;
        canvas=info("image/webp",1+u24le(start+4),1+u24le(start+7));
        if(!canvas)return null;
      }else if(tag(p,"VP8 ")){
        if(size||length<=10||(bytes[start]&1)!==0||bytes[start+3]!==0x9d||bytes[start+4]!==1||bytes[start+5]!==0x2a)return null;
        size=info("image/webp",le16(start+6)&0x3fff,le16(start+8)&0x3fff);
        if(!size)return null;
      }else if(tag(p,"VP8L")){
        if(size||length<=5||bytes[start]!==0x2f||(bytes[start+4]&0xe0)!==0)return null;
        const bits=le32(start+1);
        size=info("image/webp",1+(bits&0x3fff),1+((bits>>>14)&0x3fff));
        if(!size)return null;
      }
      p=end+(length&1);
    }
    return p===n&&size&&(!canvas||(canvas.width===size.width&&canvas.height===size.height))?size:null;
  }
  return null;
}
export function isFullSizeProductPhoto(image:RasterInfo|null):boolean{
  return !!image&&Math.min(image.width,image.height)>=MIN_PHOTO_SHORT_SIDE&&Math.max(image.width,image.height)>=MIN_PHOTO_LONG_SIDE;
}
