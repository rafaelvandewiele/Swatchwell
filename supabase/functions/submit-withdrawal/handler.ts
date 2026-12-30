import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { validateWithdrawal } from "../_shared/withdrawal.mjs";
import { withdrawalCorsHeaders } from "../_shared/withdrawal-transport.mjs";
import { withdrawalArgs, sendWithdrawalAcknowledgement } from "../_shared/withdrawal-outbox.mjs";

import { verifyWithdrawalChallenge } from "../_shared/withdrawal-challenge.mjs";

const MAX_BYTES=8192;
async function boundedBody(req:Request){
  if(Number(req.headers.get("content-length"))>MAX_BYTES||!req.body)throw new Error("invalid_body");
  const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let length=0,body="";
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      length+=value.byteLength;if(length>MAX_BYTES){void reader.cancel().catch(()=>{});throw new Error("invalid_body");}
      body+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode());
  }finally{reader.releaseLock();}
}
export function createWithdrawalHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async(req:Request)=>{
  const origin=req.headers.get("Origin")??"";
  const testOrigin=env("WITHDRAWAL_TEST_MODE")==="true"?env("WITHDRAWAL_TEST_ORIGIN")??null:null;
  const cors=withdrawalCorsHeaders(origin,testOrigin);
  if(!cors)return new Response(JSON.stringify({error:"origin_not_allowed"}),{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"}});
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  const url=env("SUPABASE_URL"),key=env("SUPABASE_SERVICE_ROLE_KEY"),sender=env("SENDER_API_TOKEN");
  // Public read-only availability: never expose secrets, queue contents or provider configuration.
  if(req.method==="GET")return reply({available:env("WITHDRAWAL_ENABLED")==="true"&&!!url&&!!key&&!!env("WITHDRAWAL_TURNSTILE_SECRET")});
  if(req.method!=="POST")return reply({error:"method_not_allowed"},405);
  if(env("WITHDRAWAL_ENABLED")!=="true"||!url||!key)return reply({error:"unavailable"},503);
  if(!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")??""))return reply({error:"invalid_content_type"},415);
  const secret=env("WITHDRAWAL_TURNSTILE_SECRET");
  if(!secret)return reply({error:"unavailable"},503);
  if(!origin)return reply({error:"origin_not_allowed"},403);
  let declaration,challenge;
  try{
    const body=await boundedBody(req);
    if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).sort().join(",")!=="challenge,declaration")throw new Error();
    declaration=validateWithdrawal(body.declaration);challenge=body.challenge;
  }catch{return reply({error:"invalid_declaration"},400);}
  if(!declaration)return reply({error:"invalid_declaration"},400);
  const proof=await verifyWithdrawalChallenge(secret,challenge,declaration.id,new URL(origin).hostname,request);
  if(proof!=="verified")return reply({error:proof==="unavailable"?"challenge_unavailable":"challenge_invalid"},proof==="unavailable"?503:400);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const args=withdrawalArgs(declaration);
  let recorded;
  try{
    const {data,error}=await admin.rpc("record_withdrawal_request",args);
    if(error||data?.status!=="recorded"||data.id!==declaration.id||typeof data.submitted_at!=="string"||
      !Number.isFinite(Date.parse(data.submitted_at)))return reply({error:"submission_not_confirmed"},data?.status==="conflict"?409:data?.status==="rate_limited"?429:503);
    recorded=data;
  }catch{return reply({error:"submission_not_confirmed"},503);}
  const receipt=(acknowledgement:"accepted"|"pending")=>reply({id:declaration.id,submittedAt:recorded.submitted_at,acknowledgement});
  if(recorded.receipt_status==="accepted")return receipt("accepted");
  // A temporary email-provider outage must not prevent a durable declaration
  // from being recorded. The operator must monitor and resolve pending receipts.
  if(!sender)return receipt("pending");
  return receipt(await sendWithdrawalAcknowledgement(admin,sender,declaration,recorded.submitted_at,request));
};
}
