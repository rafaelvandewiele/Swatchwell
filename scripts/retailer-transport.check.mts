import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fetchCheckedRetailerResponse,RetailerHttpError} from '../supabase/functions/import-wardrobe-product/retailer-transport.ts';
import {RetailerRightsError} from '../supabase/functions/import-wardrobe-product/rights-policy.ts';
import {discardResponse} from '../supabase/functions/import-wardrobe-product/response-body.ts';

const source=new URL('https://shop.example/blue-shirt');
const stall=()=>new Promise<void>(()=>{});
const reject=()=>Promise.reject(Error('upstream cleanup failed'));
function unfinished(status:number,cancel:()=>void|Promise<void>,headers?:HeadersInit){
  return new Response(new ReadableStream<Uint8Array>({cancel}),{status,headers});
}
async function deadline<T>(task:Promise<T>):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([task,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('cleanup stalled')),200);})]);}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
function fixture(responses:Response[],options:{image?:boolean;signal?:AbortSignal;checkHop?:(url:URL,hop:number)=>void}={}){
  const calls:{url:string;init?:RequestInit}[]=[],checks:{url:string;hop:number}[]=[];
  const fetcher:typeof fetch=async(input,init)=>{
    calls.push({url:String(input),init});
    const response=responses[calls.length-1];
    assert.ok(response,'unexpected external request');return response;
  };
  const run=()=>fetchCheckedRetailerResponse(source,{image:options.image??false,signal:options.signal??new AbortController().signal,fetcher,checkHop:(url,hop)=>{
    checks.push({url:url.href,hop});
    assert.equal(url.origin,source.origin,'unapproved host');
    options.checkHop?.(url,hop);
  }});
  return {run,calls,checks};
}

test('cleanup failures preserve access refusals and retry classification without extra requests',async()=>{
  for(const status of [401,403,404,405,415,429,451,500])for(const cancel of [stall,reject]){
    const f=fixture([unfinished(status,cancel)]);
    await assert.rejects(deadline(f.run()),error=>error instanceof RetailerHttpError&&error.status===status);
    assert.equal(f.calls.length,1);
  }
});
test('rights reservations win over HTTP status and redirect even when cleanup fails',async()=>{
  for(const cancel of [stall,reject])for(const [status,headers,image] of [
    [200,{'tdm-reservation':'1'},false],
    [403,{'x-robots-tag':'noai'},false],
    [302,{'x-robots-tag':'noimageindex',location:'/another-photo.jpg'},true],
  ] as const){
    const f=fixture([unfinished(status,cancel,headers)],{image});
    await assert.rejects(deadline(f.run()),RetailerRightsError);
    assert.equal(f.calls.length,1);
  }
});
test('permitted redirects keep their checks and headers without awaiting discarded bodies',async()=>{
  const response=new Response('product');
  const f=fixture([unfinished(302,stall,{location:'/blue-shirt?size=M'}),response]);
  const result=await deadline(f.run());
  assert.equal(result.response,response);
  assert.equal(result.url.href,source.href+'?size=M');
  assert.equal(await result.response.text(),'product');
  assert.deepEqual(f.checks,[{url:source.href,hop:0},{url:source.href+'?size=M',hop:1}]);
  for(const {init} of f.calls){
    assert.equal(init?.redirect,'manual');assert.equal(init?.credentials,'omit');assert.equal(init?.referrerPolicy,'no-referrer');
    assert.deepEqual([...new Headers(init?.headers)],[['accept','text/html,application/xhtml+xml']]);
  }
});
test('rejected redirects are never fetched; no extra attempt is made after four hops',async()=>{
  const denied=fixture([unfinished(302,reject,{location:'https://other.example/photo.jpg'})]);
  await assert.rejects(deadline(denied.run()),/unapproved host/);assert.equal(denied.calls.length,1);
  const wrongVariant=fixture([unfinished(302,stall,{location:'/red-shirt'})],{checkHop:url=>{assert.equal(url.pathname,source.pathname,'wrong variant');}});
  await assert.rejects(deadline(wrongVariant.run()),/wrong variant/);assert.equal(wrongVariant.calls.length,1);
  const missing=fixture([unfinished(302,reject)]);
  await assert.rejects(deadline(missing.run()),/Invalid redirect/);assert.equal(missing.calls.length,1);
  const loop=fixture(Array.from({length:4},()=>unfinished(302,stall,{location:source.href})));
  await assert.rejects(deadline(loop.run()),/Too many redirects/);assert.equal(loop.calls.length,4);
});
test('an expired or interrupted deadline prevents additional upstream requests',async()=>{
  const already=new AbortController();already.abort();
  const expired=fixture([],{signal:already.signal});
  await assert.rejects(expired.run(),{name:'AbortError'});assert.equal(expired.calls.length,0);
  const during=new AbortController();
  const interrupted=fixture([unfinished(302,()=>{during.abort();return stall();},{location:source.href})],{signal:during.signal});
  await assert.rejects(deadline(interrupted.run()),{name:'AbortError'});assert.equal(interrupted.calls.length,1);
});
test('response disposal is safe for absent, locked, closed and rejecting bodies',async()=>{
  discardResponse(new Response(null));
  const locked=unfinished(403,reject),reader=locked.body!.getReader();
  discardResponse(locked);assert.equal(locked.body?.locked,true);reader.releaseLock();
  const closed=new Response('done');await closed.text();discardResponse(closed);
  discardResponse(unfinished(403,reject));
  await new Promise(resolve=>setImmediate(resolve));
});
