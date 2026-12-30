import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { declarationFromRow, sendWithdrawalAcknowledgement } from "../_shared/withdrawal-outbox.mjs";
import { retryContractNotices } from "../_shared/contract-retry.mjs";
import { parseWithdrawalSchedulerTicket, withdrawalWorkerConfigured, parseWithdrawalQueueHealth, claimWithdrawalSchedulerTicket, finishWithdrawalSchedulerTicket, type SchedulerOutcome, type WithdrawalQueueHealth } from "../_shared/withdrawal-scheduler.mjs";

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
  const rawTicket=req.headers.get("X-Swatchwell-Withdrawal-Ticket"),ticket=parseWithdrawalSchedulerTicket(rawTicket);
  const authorization=req.headers.get("Authorization");
  const secret=env("WITHDRAWAL_WORKER_SECRET");
  if(rawTicket!==null){
    if(!ticket||authorization!==null)return reply({error:"unauthorized"},401);
  }else if(!secret||secret.length<32||!await equalSecret(authorization??"","Bearer "+secret))return reply({error:"unauthorized"},401);
  const url=env("SUPABASE_URL"),key=env("SUPABASE_SERVICE_ROLE_KEY"),sender=env("SENDER_API_TOKEN");
  const enabled=env("WITHDRAWAL_WORKER_ENABLED")==="true",configured=withdrawalWorkerConfigured(env);
  if(!url||!key||(!ticket&&(!enabled||!sender)))return reply({error:"unavailable"},503);
  let admin:ReturnType<typeof SupabaseCreateClient>;
  try{admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}catch{return reply({error:"unavailable"},503);}
  if(ticket){
    const claim=await claimWithdrawalSchedulerTicket(admin,ticket);
    if(claim!=="claimed")return reply({error:claim==="invalid"?"unauthorized":"unavailable"},claim==="invalid"?401:503);
  }
  // The untrusted pg_net response table receives only an opaque success
  // boolean. The private ticket ledger, not HTTP response data, is authoritative.
  const complete=async(body:unknown,status:number,outcome:SchedulerOutcome,health:WithdrawalQueueHealth|null=null)=>{
    if(!ticket)return reply(body,status);
    const marked=await finishWithdrawalSchedulerTicket(admin,ticket,outcome,configured,health);
    return reply({ok:marked&&status===200},marked?status:503);
  };
  // Intake configuration is diagnostic only. Never stop retrying accepted
  // declarations merely because intake is paused or its challenge key is absent.
  if(!enabled||!sender)return await complete({error:"unavailable"},503,env("WITHDRAWAL_WORKER_ENABLED")==="false"&&configured?"disabled":"unavailable");
  try{
    const {data:rows,error}=await admin.rpc("list_withdrawal_receipt_candidates");
    if(error||!Array.isArray(rows)||rows.length>10)return await complete({error:"queue_unavailable"},503,"failed");
    let accepted=0,pending=0,invalid=0,deferred=0;
    const started=Date.now();
    for(const row of rows){
      if(Date.now()-started>=60000){deferred++;continue;}
      const declaration=declarationFromRow(row);
      if(!declaration){invalid++;continue;}
      const status=await sendWithdrawalAcknowledgement(admin,sender,declaration.payload,declaration.submittedAt,request);
      if(status==="accepted")accepted++;else pending++;
    }
    const {data:health,error:healthError}=await admin.rpc("withdrawal_queue_health");
    const counts=parseWithdrawalQueueHealth(health);
    if(healthError||!counts)return await complete({error:"queue_health_unavailable",accepted,pending,invalid,deferred},503,"failed");
    // Reuse the already authenticated and independently monitored scheduler.
    // Withdrawal intake remains first; never spend its budget on contract mail.
    // The contract health endpoint checks overdue confirmations independently.
    const contracts=await retryContractNotices(admin,sender,request,started+60000);
    const outcome=invalid||!contracts.ok?"failed":counts.overdue_receipts>0?"overdue":"ok";
    return await complete({accepted,pending,invalid,deferred,queue:health},outcome==="ok"?200:503,outcome,counts);
  }catch{return await complete({error:"worker_failed"},503,"failed");}
};
}
