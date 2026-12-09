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
// PNG includes a CRC over every chunk's type and data. A small lookup table
// keeps the bounded 2 MB import check linear without a decoder dependency.
const pngCrcTable=Uint32Array.from({length:256},(_,value)=>{
  let crc=value;
  for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  return crc>>>0;
});
function pngCrc(bytes:Uint8Array,start:number,end:number):number{
  let crc=0xffffffff;
  for(let p=start;p<end;p++)crc=(crc>>>8)^pngCrcTable[(crc^bytes[p])&255];
  return (crc^0xffffffff)>>>0;
}
function validPngHeader(bytes:Uint8Array):boolean{
  const depth=bytes[24],colour=bytes[25];
  const allowed=colour===0?[1,2,4,8,16]:colour===3?[1,2,4,8]:[2,4,6].includes(colour)?[8,16]:[];
  return allowed.includes(depth)&&bytes[26]===0&&bytes[27]===0&&bytes[28]<=1;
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
    if(!size||!validPngHeader(bytes))return null;
    const depth=bytes[24],colour=bytes[25];
    let hasData=false,startedData=false,endedData=false,hasPalette=false,p=8;
    for(let chunk=0;chunk<4096&&p+12<=n;chunk++){
      const length=u32(p),end=p+12+length;
      if(end>n||length>0x7fffffff)return null;
      const type=String.fromCharCode(...bytes.subarray(p+4,p+8));
      if(!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)||pngCrc(bytes,p+4,end-4)!==u32(end-4))return null;
      if(type==="IHDR"){
        if(chunk!==0||length!==13)return null;
      }else if(type==="PLTE"){
        if(hasPalette||startedData||colour===0||colour===4||!length||length%3!==0||length>768||colour===3&&length/3>2**depth)return null;
        hasPalette=true;
      }else if(type==="IDAT"){
        if(endedData||colour===3&&!hasPalette)return null;
        startedData=true;
        if(length>0)hasData=true;
      }else if(type==="IEND"){
        return hasData&&length===0&&end===n?size:null;
      }else{
        // Unknown critical chunks and animation controls are not supported.
        if(/^[A-Z]/.test(type)||["acTL","fcTL","fdAT"].includes(type))return null;
        if(startedData)endedData=true;
      }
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
