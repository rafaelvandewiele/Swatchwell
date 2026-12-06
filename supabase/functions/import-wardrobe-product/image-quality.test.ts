import {describe,it,expect} from "vitest";
import {inspectRasterImage,isFullSizeProductPhoto} from "./image-quality";
import {jpegFixture} from "./image-fixtures";
import {deflateSync} from "node:zlib";
function png(width:number,height:number){
 const chunk=(type:string,data:Uint8Array)=>{
  const body=Buffer.concat([Buffer.from(type),data]);let crc=0xffffffff;
  for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const prefix=Buffer.alloc(4),suffix=Buffer.alloc(4);prefix.writeUInt32BE(data.length);suffix.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([prefix,body,suffix]);
 };
 const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(height,4);h[8]=8;h[9]=0;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",h),chunk("IDAT",deflateSync(Buffer.alloc((width+1)*height))),chunk("IEND",Buffer.alloc(0))]);
}
describe("bounded raster header and original quality",()=>{
 it("reads a valid encoded JPEG's actual dimensions",()=>{
  expect(inspectRasterImage(jpegFixture(1200,1800))).toEqual({contentType:"image/jpeg",width:1200,height:1800});
  expect(isFullSizeProductPhoto(inspectRasterImage(jpegFixture(1200,1800)))).toBe(true);
 });
 it.each([[40,40],[599,1500],[800,999]])("rejects low resolution %i x %i",(w,h)=>expect(isFullSizeProductPhoto(inspectRasterImage(jpegFixture(w,h)))).toBe(false));
 it("rejects magic-only, truncated and oversized-dimension JPEGs",()=>{
  expect(inspectRasterImage(Uint8Array.from([255,216,255,1,2]))).toBeNull();
  expect(inspectRasterImage(jpegFixture().slice(0,200))).toBeNull();
  const bytes=jpegFixture();bytes[94]=255;bytes[95]=255;
  expect(inspectRasterImage(bytes)).toBeNull();
 });
 it("validates PNG dimensions and rejects missing end chunks",()=>{
  const bytes=png(800,1200);
  expect(inspectRasterImage(bytes)).toEqual({contentType:"image/png",width:800,height:1200});
  expect(isFullSizeProductPhoto(inspectRasterImage(png(16,16)))).toBe(false);
  expect(inspectRasterImage(bytes.slice(0,-12))).toBeNull();
 });
 it("reads WebP VP8 and VP8L dimension headers and rejects contradictory or truncated containers",()=>{
  function webp(type:string,data:Buffer){
   const b=Buffer.alloc(20+data.length+(data.length&1));b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WEBP",8);b.write(type,12);b.writeUInt32LE(data.length,16);data.copy(b,20);return b;
  }
  // Structural header fixtures, not a complete decoded WebP bitstream.
  const vp8=Buffer.alloc(12);vp8.set([0,0,0,0x9d,1,0x2a]);vp8.writeUInt16LE(1200,6);vp8.writeUInt16LE(1800,8);
  const lossless=Buffer.alloc(6);lossless[0]=0x2f;lossless.writeUInt32LE(1199|(1799<<14),1);
  expect(inspectRasterImage(webp("VP8 ",vp8))).toEqual({contentType:"image/webp",width:1200,height:1800});
  expect(inspectRasterImage(webp("VP8L",lossless))).toEqual({contentType:"image/webp",width:1200,height:1800});
  expect(inspectRasterImage(webp("VP8 ",vp8).subarray(0,-1))).toBeNull();
 });
});
