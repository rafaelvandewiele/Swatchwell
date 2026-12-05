import { receiptText, withdrawalCopy, validateWithdrawal } from "./withdrawal.mjs";

export function withdrawalArgs(payload){
  return {p_id:payload.id,p_language:payload.language,p_name:payload.name,p_contract:payload.contract,p_email:payload.email};
}
export function declarationFromRow(row){
  const payload=validateWithdrawal({id:row?.id,language:row?.language,name:row?.consumer_name,
    contract:row?.contract_reference,email:row?.acknowledgement_email,confirmed:true});
  if(!payload||typeof row.submitted_at!=="string"||!Number.isFinite(Date.parse(row.submitted_at)))return null;
  return {payload,submittedAt:row.submitted_at};
}
export async function sendWithdrawalAcknowledgement(admin,resendKey,payload,submittedAt,request=fetch){
  const valid=validateWithdrawal(payload);
  if(!valid||!resendKey||typeof submittedAt!=="string"||!Number.isFinite(Date.parse(submittedAt)))return "pending";
  try{
    const {data:claim,error:claimError}=await admin.rpc("claim_withdrawal_receipt",withdrawalArgs(valid));
    if(claimError||!claim)return "pending";
    if(claim.status==="accepted")return "accepted";
    if(claim.status!=="claimed"||typeof claim.claim!=="string"||!Number.isFinite(Date.parse(claim.claim)))return "pending";
    const result=await request("https://api.resend.com/emails",{method:"POST",
      headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json","Idempotency-Key":"swatchwell-withdrawal-"+valid.id},
      body:JSON.stringify({from:"Swatchwell <swatchwell@veyca.dev>",to:[valid.email],subject:withdrawalCopy[valid.language].subject,text:receiptText(valid,submittedAt,withdrawalCopy)}),
      signal:AbortSignal.timeout(12000)});
    if(!result.ok)return "pending";
    const email=await result.json();
    if(typeof email.id!=="string"||!email.id)return "pending";
    const {data:marked,error:markError}=await admin.rpc("finish_withdrawal_receipt",{p_id:valid.id,p_claim:claim.claim,p_provider_id:email.id});
    return !markError&&marked===true?"accepted":"pending";
  }catch{return "pending";}
}
