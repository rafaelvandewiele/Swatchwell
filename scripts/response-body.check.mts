import {test} from "node:test";
import assert from "node:assert/strict";
import {readBounded,readBoundedPrefix} from "../supabase/functions/import-wardrobe-product/response-body.ts";
const bytes=(length:number,offset=0)=>Uint8Array.from({length},(_,i)=>(i+offset)%251);
function chunked(chunks:Uint8Array[],cancel?:()=>void|Promise<void>,headers?:HeadersInit){
  let i=0;
  return new Response(new ReadableStream<Uint8Array>({
    pull(controller){if(i===chunks.length)controller.close();else controller.enqueue(chunks[i++]);},cancel,
  }),{headers});
}
// Give a stalled cancellation a short bounded window. The production helper
// should already have returned its outcome before the deadline.
async function deadline<T>(task:Promise<T>):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([task,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Cancellation stalled")),100);})]);}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
test("bounded full responses preserve every byte across buffer growth and release the stream lock",async()=>{
  const expected=bytes(180000),parts=[expected.subarray(0,32000),expected.subarray(32000,65537),expected.subarray(65537,130000),expected.subarray(130000)];
  const response=chunked(parts,undefined,{"content-length":"180000"});
  assert.deepEqual(await readBounded(response,180000),expected);
  assert.equal(response.body?.locked,false);
  const tiny=chunked(Array.from({length:2000},(_,i)=>bytes(1,i)));
  assert.deepEqual(await readBounded(tiny,2048),bytes(2000));assert.equal(tiny.body?.locked,false);
});
test("oversized bodies and declared lengths reject without waiting for cancellation",async()=>{
  let cancelled=0;
  const stall=()=>{cancelled++;return new Promise<void>(()=>{});};
  const declared=chunked([bytes(10)],stall,{"content-length":"1000"});
  await assert.rejects(deadline(readBounded(declared,10)),/Response too large/);
  const streamed=chunked([bytes(20),bytes(20),bytes(20)],stall);
  await assert.rejects(deadline(readBounded(streamed,30)),/Response too large/);
  assert.equal(cancelled,2);assert.equal(streamed.body?.locked,false);assert.equal(declared.body?.locked,false);
});
test("bounded HTML prefix returns the exact cap and marks only cap-reaching reads conservatively truncated",async()=>{
  const expected=bytes(200000),small=chunked([expected.subarray(0,100),expected.subarray(100,3000)]);
  assert.deepEqual(await readBoundedPrefix(small,4000),{bytes:expected.subarray(0,3000),truncated:false});
  assert.equal(small.body?.locked,false);
  const large=chunked([expected.subarray(0,70000),expected.subarray(70000,180000),expected.subarray(180000)],()=>new Promise<void>(()=>{}));
  assert.deepEqual(await deadline(readBoundedPrefix(large,120000)),{bytes:expected.subarray(0,120000),truncated:true});
  assert.equal(large.body?.locked,false);
  assert.deepEqual(await readBoundedPrefix(chunked([bytes(20)]),20),{bytes:bytes(20),truncated:true});
});
test("invalid limits, absent body and stream errors fail without leaving the reader locked",async()=>{
  for(const read of [readBounded,readBoundedPrefix]){
    for(const limit of [0,-1,NaN,Infinity,1.5])await assert.rejects(read(new Response("ok"),limit),/Invalid byte limit/);
    await assert.rejects(read(new Response(null),20),/Missing body/);
    const response=new Response(new ReadableStream<Uint8Array>({pull(controller){controller.error(Error("upstream aborted"));}}));
    await assert.rejects(read(response,20),/upstream aborted/);assert.equal(response.body?.locked,false);
  }
});
