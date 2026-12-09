// Bounded response bodies for the importer. Never wait for an untrusted
// upstream cancellation promise before returning an already known result.
// Fetch's AbortSignal remains responsible for interrupting pending reads.
function validLimit(maxBytes:number):void{
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1)throw new Error("Invalid byte limit");
}
function cancelBody(body:ReadableStream<Uint8Array>):void{
  try{void body.cancel().catch(()=>undefined);}catch{/* Already locked or closed. */}
}
export function discardResponse(response:Response):void{
  if(response.body)cancelBody(response.body);
}
async function consumeBounded(response:Response,maxBytes:number,prefix:boolean):Promise<{bytes:Uint8Array;truncated:boolean}>{
  validLimit(maxBytes);
  if(!response.body)throw new Error("Missing body");
  if(!prefix&&Number(response.headers.get("content-length"))>maxBytes){
    cancelBody(response.body);
    throw new Error("Response too large");
  }
  const reader=response.body.getReader();
  // Geometric growth avoids retaining an unbounded array of tiny chunks.
  // Allocation never exceeds the caller's existing byte cap.
  let buffer=new Uint8Array(Math.min(65536,maxBytes)),size=0,finished=false;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done){finished=true;return {bytes:buffer.subarray(0,size),truncated:false};}
      if(!prefix&&value.byteLength>maxBytes-size)throw new Error("Response too large");
      const take=Math.min(value.byteLength,maxBytes-size);
      if(take){
        const required=size+take;
        if(required>buffer.length){
          const grown=new Uint8Array(Math.min(maxBytes,Math.max(required,buffer.length*2)));
          grown.set(buffer.subarray(0,size));buffer=grown;
        }
        buffer.set(value.subarray(0,take),size);size=required;
      }
      // At the exact cap conservatively require explicit identity rather
      // than request more HTML just to distinguish exact length from excess.
      if(prefix&&size===maxBytes)return {bytes:buffer.subarray(0,size),truncated:true};
    }
  }finally{
    if(!finished){try{void reader.cancel().catch(()=>undefined);}catch{/* Already errored. */}}
    reader.releaseLock();
  }
}
export async function readBounded(response:Response,maxBytes:number):Promise<Uint8Array>{
  return (await consumeBounded(response,maxBytes,false)).bytes;
}
export async function readBoundedPrefix(response:Response,maxBytes:number):Promise<{bytes:Uint8Array;truncated:boolean}>{
  return consumeBounded(response,maxBytes,true);
}
