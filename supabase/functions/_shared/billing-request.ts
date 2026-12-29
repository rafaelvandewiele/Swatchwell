/** Read at most maxBytes before decoding. Never trust Content-Length alone. */
export async function readBoundedText(req:Request,maxBytes:number):Promise<string>{
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1)throw new Error("invalid_limit");
  const declared=req.headers.get("content-length");
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))throw new Error("body_too_large");
  if(!req.body)return "";
  const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,body="";
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>maxBytes)throw new Error("body_too_large");
      body+=decoder.decode(value,{stream:true});
    }
    return body+decoder.decode();
  }catch(error){try{await reader.cancel();}catch{}throw error;}
  finally{reader.releaseLock();}
}
