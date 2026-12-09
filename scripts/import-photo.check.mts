import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeEncodedProductPhoto,fullSizeImportedPhotoDimensions,probeImportedProductPhoto} from "../packages/shared/src/import-photo.ts";
const photo={contentType:"image/jpeg",base64:"/9j/AQI="};
test("encoded product photos enforce the actual two-megabyte byte limit, not just string length",()=>{
  const max="A".repeat(2666667)+"=",over="A".repeat(2666668);
  assert.deepEqual(normalizeEncodedProductPhoto(photo),photo);
  assert.equal(normalizeEncodedProductPhoto({...photo,base64:max})?.base64,max);
  assert.equal(normalizeEncodedProductPhoto({...photo,base64:over}),null);
  for(const input of [null,undefined,{},"https://example.org/photo.jpg",{...photo,contentType:"image/svg+xml"},{...photo,base64:""},{...photo,base64:"AA=A"},{...photo,base64:"AAA"},{...photo,base64:"===="},{...photo,base64:"AAAA\n"},{...photo,base64:"data:image/jpeg;base64,AAAA"}])assert.equal(normalizeEncodedProductPhoto(input),null);
});
test("shared imported photo dimensions reject undersized, noninteger and excessive pixel counts",()=>{
  for(const [width,height] of [[600,1000],[1000,600],[1200,1800],[4000,8000]])assert.deepEqual(fullSizeImportedPhotoDimensions({width,height}),{width,height});
  for(const [width,height] of [[40,40],[599,1500],[999,999],[12000,12000],[12001,1000],[600.5,1200],[NaN,1200],[Infinity,1200],[1200,-1]])assert.equal(fullSizeImportedPhotoDimensions({width,height}),undefined);
  for(const value of [null,{}, {width:"1200",height:1800}])assert.equal(fullSizeImportedPhotoDimensions(value),undefined);
});
test("native image probe accepts only a bounded inline photo and reports its local dimensions",async()=>{
  const calls:string[]=[];
  const result=await probeImportedProductPhoto(photo,async uri=>{calls.push(uri);return {width:1800,height:1200};});
  assert.deepEqual(result,{uri:"data:image/jpeg;base64,/9j/AQI=",dimensions:{width:1800,height:1200}});
  assert.deepEqual(calls,[result?.uri]);
  assert.equal(await probeImportedProductPhoto(null,async uri=>{calls.push(uri);return {width:1200,height:1800};}),null);
  assert.equal(await probeImportedProductPhoto({...photo,contentType:"image/svg+xml"},async uri=>{calls.push(uri);return {width:1200,height:1800};}),null);
  assert.equal(calls.length,1);
});
test("native probe failure, low resolution or timeout leaves no imported photo",async()=>{
  assert.equal(await probeImportedProductPhoto(photo,async()=>({width:40,height:40})),null);
  assert.equal(await probeImportedProductPhoto(photo,async()=>({width:12000,height:12000})),null);
  assert.equal(await probeImportedProductPhoto(photo,async()=>{throw Error("decode failed");}),null);
  assert.equal(await probeImportedProductPhoto(photo,()=>{throw Error("unsupported format");}),null);
  let complete!:(value:unknown)=>void;
  const pending=new Promise(resolve=>{complete=resolve;});
  assert.equal(await probeImportedProductPhoto(photo,()=>pending,1),null);
  complete({width:1200,height:1800});
});
