// Scheduled requests carry a one-use ticket, not the long-lived manual secret.
export function parseWithdrawalSchedulerTicket(value){
  if(typeof value!=="string"||value.length!==101)return null;
  const match=/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([0-9a-f]{64})$/.exec(value);
  return match?{id:match[1],proof:match[2]}:null;
}
export function withdrawalWorkerConfigured(env){
  return typeof env("WITHDRAWAL_WORKER_SECRET")==="string"&&env("WITHDRAWAL_WORKER_SECRET").length>=32&&
    !!env("WITHDRAWAL_TURNSTILE_SECRET")&&!!env("SENDER_API_TOKEN")&&
    ["true","false"].includes(env("WITHDRAWAL_ENABLED"))&&["true","false"].includes(env("WITHDRAWAL_WORKER_ENABLED"));
}
export function parseWithdrawalQueueHealth(data){
  if(!data||typeof data!=="object"||Array.isArray(data))return null;
  const {pending_receipts,overdue_receipts,pending_review}=data;
  if(![pending_receipts,overdue_receipts,pending_review].every(v=>Number.isSafeInteger(v)&&v>=0)||overdue_receipts>pending_receipts)return null;
  return {pending_receipts,overdue_receipts,pending_review};
}
export async function claimWithdrawalSchedulerTicket(admin,ticket){
  try{
    const {data,error}=await admin.rpc("claim_withdrawal_scheduler_ticket",{p_id:ticket.id,p_proof:ticket.proof});
    return error?"unavailable":data===true?"claimed":"invalid";
  }catch{return "unavailable";}
}
export async function finishWithdrawalSchedulerTicket(admin,ticket,outcome,configured,health=null){
  try{
    const {data,error}=await admin.rpc("finish_withdrawal_scheduler_ticket",{
      p_id:ticket.id,p_proof:ticket.proof,p_outcome:outcome,p_configured:configured,
      p_pending:health?.pending_receipts??null,p_overdue:health?.overdue_receipts??null,p_review:health?.pending_review??null
    });
    return !error&&data===true;
  }catch{return false;}
}
