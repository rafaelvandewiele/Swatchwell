import {test} from "node:test";
import assert from "node:assert/strict";
import {deflateSync} from "node:zlib";
import {inspectRasterImage,isFullSizeProductPhoto} from "../supabase/functions/import-wardrobe-product/image-quality.ts";
import {jpegFixture} from "../supabase/functions/import-wardrobe-product/image-fixtures.ts";
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function chunk(type:string,data:Uint8Array=Buffer.alloc(0)){
  const body=Buffer.concat([Buffer.from(type),data]);let crc=0xffffffff;
  for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const prefix=Buffer.alloc(4),suffix=Buffer.alloc(4);prefix.writeUInt32BE(data.length);suffix.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([prefix,body,suffix]);
}
function header(width=800,height=1200,depth=8,colour=0,compression=0,filter=0,interlace=0){
  const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(height,4);h.set([depth,colour,compression,filter,interlace],8);return chunk("IHDR",h);
}
const png=(...parts:Buffer[])=>Buffer.concat([signature,...parts]);
const end=chunk("IEND");
const data=deflateSync(Buffer.alloc(801*1200));
const idat=chunk("IDAT",data);
const palette=chunk("PLTE",Buffer.from([40,40,40,220,220,220]));
test("encoded PNG dimensions and valid split IDAT / ancillary chunks",()=>{
  const first=chunk("IDAT",data.subarray(0,20)),second=chunk("IDAT",data.subarray(20));
  const text=chunk("tEXt",Buffer.from("Title\0Product"));
  for(const bytes of [png(header(),idat,end),png(header(),text,first,chunk("IDAT"),second,text,end)]){
    assert.deepEqual(inspectRasterImage(bytes),{contentType:"image/png",width:800,height:1200});
    assert.equal(isFullSizeProductPhoto(inspectRasterImage(bytes)),true);
  }
  const indexedData=chunk("IDAT",deflateSync(Buffer.alloc(101*1200)));
  assert.deepEqual(inspectRasterImage(png(header(800,1200,1,3),palette,indexedData,end)),{contentType:"image/png",width:800,height:1200});
});
test("PNG rejects corruption in every chunk and invalid IHDR fields",()=>{
  for(const damaged of [header(),idat,end]){
    const copy=Buffer.from(damaged);copy[copy.length-1]^=1;
    assert.equal(inspectRasterImage(png(damaged===end||damaged===idat?header():copy,damaged===idat?copy:idat,damaged===end?copy:end)),null);
  }
  for(const h of [header(800,1200,3,0),header(800,1200,8,1),header(800,1200,4,2),header(800,1200,16,3),header(800,1200,1,4),header(800,1200,2,6),header(800,1200,8,0,1),header(800,1200,8,0,0,1),header(800,1200,8,0,0,0,2)])assert.equal(inspectRasterImage(png(h,idat,end)),null);
});
test("PNG rejects duplicated headers, malformed palettes, separated IDAT and animated/unknown critical chunks",()=>{
  for(const bytes of [
    png(header(),header(),idat,end),png(header(),chunk("PLTE",Buffer.from([0,0,0])),idat,end),
    png(header(800,1200,8,3),idat,end),png(header(800,1200,1,3),chunk("PLTE",Buffer.alloc(9)),idat,end),
    png(header(800,1200,8,3),chunk("PLTE",Buffer.alloc(4)),idat,end),png(header(800,1200,8,3),palette,palette,idat,end),
    png(header(800,1200,8,3),idat,palette,end),png(header(),idat,chunk("tEXt",Buffer.from("a\0b")),idat,end),
    png(header(),chunk("IDAT"),end),png(header(),chunk("acTL",Buffer.alloc(8)),idat,end),png(header(),chunk("fcTL",Buffer.alloc(26)),idat,end),
    png(header(),chunk("fdAT",Buffer.alloc(8)),idat,end),png(header(),chunk("BADX",Buffer.alloc(1)),idat,end),
    png(header(),chunk("a1BC",Buffer.alloc(1)),idat,end),png(header(),idat,chunk("IEND",Buffer.alloc(1))),png(header(),idat,end,end)
  ])assert.equal(inspectRasterImage(bytes),null);
});
test("JPEG and WebP dimensions and minimum quality remain unchanged",()=>{
  assert.deepEqual(inspectRasterImage(jpegFixture(1200,1800)),{contentType:"image/jpeg",width:1200,height:1800});
  for(const [w,h] of [[40,40],[599,1500],[800,999]])assert.equal(isFullSizeProductPhoto(inspectRasterImage(jpegFixture(w,h))),false);
  const real=Buffer.from("UklGRnwAAABXRUJQVlA4THAAAAAvr8TBAQdQwAIWsP8BAEX6/58i+p/63//+97///e9///vf//73v//973//+9///ve///3vf//73//+97///e9///vf//73v//973//+9///ve///3vf//73//+97///e9///vf//73v//973//+/9d","base64");
  assert.deepEqual(inspectRasterImage(real),{contentType:"image/webp",width:1200,height:1800});
  assert.equal(inspectRasterImage(real.subarray(0,-1)),null);
});
