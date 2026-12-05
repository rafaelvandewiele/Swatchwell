import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { validateWithdrawal, receiptText, withdrawalCopy } from "../../../packages/shared/src/withdrawal.mjs";

const MAX_BYTES=4096;
async function boundedBody(req:Request){
  if(Number(req.headers.get("content-length"))>MAX_BYTES||!req.body)throw new Error("invalid_body");
  const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let length=0,body="";
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      length+=value.byteLength;if(length>MAX_BYTES){await reader.cancel();throw new Error("invalid_body");}
      body+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode());
  }finally{reader.releaseLock();}
}
Deno.serve(async(req)=>{
  const allowed=Deno.env.get("WITHDRAWAL_ORIGIN")||"https://swatchwell.veyca.dev";
  const origin=req.headers.get("Origin")??"";
  const cors={"Access-Control-Allow-Origin":allowed,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
  if(origin&&origin!==allowed)return reply({error:"origin_not_allowed"},403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return reply({error:"method_not_allowed"},405);
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),resend=Deno.env.get("RESEND_API_KEY");
  if(Deno.env.get("WITHDRAWAL_ENABLED")!=="true"||!url||!key||!resend)return reply({error:"unavailable"},503);
  if(!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")??""))return reply({error:"invalid_content_type"},415);
  let declaration;
  try{declaration=validateWithdrawal(await boundedBody(req));}catch{return reply({error:"invalid_declaration"},400);}
  if(!declaration)return reply({error:"invalid_declaration"},400);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const args={p_id:declaration.id,p_language:declaration.language,p_name:declaration.name,p_contract:declaration.contract,p_email:declaration.email};
  let recorded;
  try{
    const {data,error}=await admin.rpc("record_withdrawal_request",args);
    if(error||data?.status!=="recorded"||data.id!==declaration.id||typeof data.submitted_at!=="string"||
      !Number.isFinite(Date.parse(data.submitted_at)))return reply({error:"submission_not_confirmed"},data?.status==="conflict"?409:503);
    recorded=data;
  }catch{return reply({error:"submission_not_confirmed"},503);}
  const receipt=(acknowledgement:"accepted"|"pending")=>reply({id:declaration.id,submittedAt:recorded.submitted_at,acknowledgement});
  if(recorded.receipt_status==="accepted")return receipt("accepted");
  try{
    const {data:claim,error:claimError}=await admin.rpc("claim_withdrawal_receipt",args);
    if(claimError||!claim)return receipt("pending");
    if(claim.status==="accepted")return receipt("accepted");
    if(claim.status!=="claimed"||typeof claim.claim!=="string")return receipt("pending");
    const result=await fetch("https://api.resend.com/emails",{method:"POST",
      headers:{Authorization:"Bearer "+resend,"Content-Type":"application/json","Idempotency-Key":"swatchwell-withdrawal-"+declaration.id},
      body:JSON.stringify({from:"Swatchwell <swatchwell@veyca.dev>",to:[declaration.email],subject:withdrawalCopy[declaration.language].subject,text:receiptText(declaration,recorded.submitted_at,withdrawalCopy)}),
      signal:AbortSignal.timeout(12000)});
    if(!result.ok)return receipt("pending");
    const email=await result.json();
    if(typeof email.id!=="string"||!email.id)return receipt("pending");
    const {data:marked,error:markError}=await admin.rpc("finish_withdrawal_receipt",{p_id:declaration.id,p_claim:claim.claim,p_provider_id:email.id});
    return receipt(!markError&&marked===true?"accepted":"pending");
  }catch{return receipt("pending");}
});
