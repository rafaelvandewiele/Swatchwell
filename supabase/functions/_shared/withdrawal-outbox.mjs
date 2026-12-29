import { receiptText, withdrawalCopy, validateWithdrawal } from "./withdrawal.mjs";
import { createSenderBody, dispatchSenderEmail, validSenderBody } from "./sender-api.mjs";

export function withdrawalArgs(payload){
  return {p_id:payload.id,p_language:payload.language,p_name:payload.name,p_contract:payload.contract,p_email:payload.email};
}
export function declarationFromRow(row){
  const payload=validateWithdrawal({id:row?.id,language:row?.language,name:row?.consumer_name,
    contract:row?.contract_reference,email:row?.acknowledgement_email,confirmed:true});
  if(!payload||typeof row.submitted_at!=="string"||!Number.isFinite(Date.parse(row.submitted_at)))return null;
  return {payload,submittedAt:row.submitted_at};
}
function verifiedReceiptBody(body,email){
  if(typeof body!=="string"||new TextEncoder().encode(body).length>8192)return false;
  try{
    const value=JSON.parse(body);
    return value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).sort().join(",")==="from,subject,text,to"&&
      validSenderBody(body,email)&&
      typeof value.subject==="string"&&value.subject.length>0&&value.subject.length<=200&&!/[\r\n]/.test(value.subject)&&
      typeof value.text==="string"&&value.text.length>0&&value.text.length<=6000;
  }catch{return false;}
}
export async function sendWithdrawalAcknowledgement(admin,senderKey,payload,submittedAt,request=fetch){
  const valid=validateWithdrawal(payload);
  if(!valid||!senderKey||typeof submittedAt!=="string"||!Number.isFinite(Date.parse(submittedAt)))return "pending";
  try{
    // Atomically freeze every provider field before the first send. A retry
    // after a deployment must reuse the exact body with the same provider key.
    const proposedBody=createSenderBody({to:valid.email,subject:withdrawalCopy[valid.language].subject,text:receiptText(valid,submittedAt,withdrawalCopy)});
    const {data:claim,error:claimError}=await admin.rpc("claim_withdrawal_receipt",{...withdrawalArgs(valid),p_receipt_body:proposedBody});
    if(claimError||!claim)return "pending";
    if(claim.status==="accepted")return "accepted";
    if(claim.status!=="claimed"||typeof claim.claim!=="string"||!Number.isFinite(Date.parse(claim.claim))||!verifiedReceiptBody(claim.receipt_body,valid.email))return "pending";
    const providerId=await dispatchSenderEmail(senderKey,claim.receipt_body,"swatchwell-withdrawal-"+valid.id,request);
    if(!providerId)return "pending";
    const {data:marked,error:markError}=await admin.rpc("finish_withdrawal_receipt",{p_id:valid.id,p_claim:claim.claim,p_provider_id:providerId});
    return !markError&&marked===true?"accepted":"pending";
  }catch{return "pending";}
}
