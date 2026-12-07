import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { parseWearCommand, wearRpcArgs, validateWearResult } from "../_shared/wear-history-command.mjs";

const MAX_BYTES=24576;
async function readBody(req:Request){
  if(Number(req.headers.get("content-length"))>MAX_BYTES||!req.body)throw new Error("invalid_body");
  const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let size=0,body="";
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw new Error("invalid_body");}
      body+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode());
  }finally{reader.releaseLock();}
}
Deno.serve(async(req)=>{
  const origin=req.headers.get("Origin")??"";
  const allowed=new Set(["https://swatchwell.app","https://swatchwell.veyca.dev",...(Deno.env.get("WEAR_HISTORY_EXTRA_ORIGINS")??"").split(",").map(x=>x.trim()).filter(Boolean)]);
  const headers:Record<string,string>={"Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
  if(allowed.has(origin))headers["Access-Control-Allow-Origin"]=origin;
  const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
  if(origin&&!allowed.has(origin))return reply({error:"origin_not_allowed"},403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply({error:"method_not_allowed"},405);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  // Absence of the old env flag is allowed only because the protected
  // RPCs do not exist before the atomic database cutover. The database
  // owns the write pause; an explicitly configured non-true flag is a veto.
  const legacyFlag=Deno.env.get("WEAR_HISTORY_ATOMIC_ENABLED");
  if((legacyFlag!==undefined&&legacyFlag!=="true")||!url||!anon||!service)return reply({error:"unavailable"},503);
  const token=/^Bearer ([^\s]+)$/.exec(req.headers.get("Authorization")??"")?.[1];
  if(!token||token.length>8192)return reply({error:"authentication_required"},401);
  if(!/^application\/json(?:;|$)/i.test(req.headers.get("Content-Type")??""))return reply({error:"invalid_content_type"},415);
  let command;
  try{command=parseWearCommand(await readBody(req));}catch{return reply({error:"invalid_request"},400);}
  if(!command)return reply({error:"invalid_request"},400);
  const options={auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input:RequestInfo|URL,init?:RequestInit)=>fetch(input,{...init,signal:AbortSignal.timeout(12000)})}};
  try{
    // Never derive actor identity from request JSON or unverified JWT claims.
    const client=createClient(url,anon,options);
    const {data:{user},error:authError}=await client.auth.getUser(token);
    if(authError||!user?.email_confirmed_at)return reply({error:"authentication_required"},401);
    const rpc=wearRpcArgs(command,user.id);
    if(!rpc)return reply({error:"account_changed"},403);
    const admin=createClient(url,service,options);
    const {data,error}=await admin.rpc(rpc.name,rpc.args);
    if(error){
      if(error.code==="42501")return reply({error:"access_denied"},403);
      if(error.code==="22023")return reply({error:"invalid_request"},400);
      if(error.code==="23505")return reply({error:"reload_required"},409);
      if(error.code==="PGRST202"||error.code==="42883"||error.code==="55000")return reply({error:"unavailable"},503);
      return reply({error:"operation_not_confirmed"},503);
    }
    const result=validateWearResult(command,data);
    if(!result)return reply({error:"operation_not_confirmed"},503);
    if(result.status==="conflict"||result.status==="planner_linked")return reply(result,409);
    if(result.status==="not_found")return reply(result,404);
    return reply(result);
  }catch{return reply({error:"operation_not_confirmed"},503);}
});
