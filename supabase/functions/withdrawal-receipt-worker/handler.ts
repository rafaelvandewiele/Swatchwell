import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { declarationFromRow, sendWithdrawalAcknowledgement } from "../_shared/withdrawal-outbox.mjs";

const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
async function equalSecret(received:string,expected:string){
  const enc=new TextEncoder();
  const a=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(received)));
  const b=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(expected)));
  let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];
  return difference===0;
}
export function createWithdrawalWorker(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async(req:Request)=>{
  if(req.method!=="POST")return reply({error:"method_not_allowed"},405);
  const secret=env("WITHDRAWAL_WORKER_SECRET");
  if(!secret||secret.length<32||!await equalSecret(req.headers.get("Authorization")??"","Bearer "+secret))return reply({error:"unauthorized"},401);
  const url=env("SUPABASE_URL"),key=env("SUPABASE_SERVICE_ROLE_KEY"),resend=env("RESEND_API_KEY");
  if(env("WITHDRAWAL_WORKER_ENABLED")!=="true"||!url||!key||!resend)return reply({error:"unavailable"},503);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  try{
    // Server clock and SQL choose only records that can still be retried.
    // The claim function independently rechecks quota/lease under a lock.
    const {data:rows,error}=await admin.rpc("list_withdrawal_receipt_candidates");
    if(error||!Array.isArray(rows)||rows.length>10)return reply({error:"queue_unavailable"},503);
    let accepted=0,pending=0,invalid=0,deferred=0;
    const started=Date.now();
    for(const row of rows){
      if(Date.now()-started>=60000){deferred++;continue;}
      const declaration=declarationFromRow(row);
      if(!declaration){invalid++;continue;}
      const status=await sendWithdrawalAcknowledgement(admin,resend,declaration.payload,declaration.submittedAt,request);
      if(status==="accepted")accepted++;else pending++;
    }
    const {data:health,error:healthError}=await admin.rpc("withdrawal_queue_health");
    // Never return consumer data to a scheduler. Persistent pending entries
    // require an operator response, even if they exhausted automatic retries.
    if(healthError||!health)return reply({error:"queue_health_unavailable",accepted,pending,invalid,deferred},503);
    return reply({accepted,pending,invalid,deferred,queue:health},invalid||Number(health.overdue_receipts)>0?503:200);
  }catch{return reply({error:"worker_failed"},503);}
};
}
