// Frozen provider request is read from the database, never from a browser.
const idPattern=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const from="Swatchwell <swatchwell@veyca.dev>";
const encoder=new TextEncoder();
export async function contractAttemptDigest(checkoutKey){
  if(typeof checkoutKey!=="string"||!/^swatchwell-checkout-v2-cus_[A-Za-z0-9_]+-(?:first|cs_(?:test|live)_[A-Za-z0-9_]+)$/.test(checkoutKey)||checkoutKey.length>255)throw Error("invalid_checkout_attempt");
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(checkoutKey))),x=>x.toString(16).padStart(2,"0")).join("");
}
function frozenBody(body,recipient){
  if(typeof body!=="string"||encoder.encode(body).length>150000||typeof recipient!=="string"||recipient.length>254||!/^[^@\s]+@[^@\s]+$/.test(recipient))return false;
  try{
    const b=JSON.parse(body);
    return b&&typeof b==="object"&&!Array.isArray(b)&&Object.keys(b).sort().join(",")==="from,subject,text,to"&&
      b.from===from&&Array.isArray(b.to)&&b.to.length===1&&b.to[0]===recipient&&typeof b.subject==="string"&&
      b.subject.length>0&&b.subject.length<=200&&!/[\u0000-\u001f\u007f]/.test(b.subject)&&
      typeof b.text==="string"&&encoder.encode(b.text).length<=120000&&b.text.length>0;
  }catch{return false;}
}
export async function dispatchContractNotice(admin,id,resendKey,request=fetch){
  if(typeof id!=="string"||!idPattern.test(id)||typeof resendKey!=="string"||!resendKey)return "pending";
  try{
    const {data:claim,error}=await admin.rpc("claim_contract_notice",{p_id:id});
    if(error||!claim)return "pending";
    if(claim.status==="accepted")return claim.delivery==="delivered"?"delivered":claim.delivery==="failed"?"failed":"accepted";
    if(claim.status!=="claimed"||typeof claim.claim!=="string"||!Number.isFinite(Date.parse(claim.claim))||!frozenBody(claim.body,claim.recipient))return "pending";
    const r=await request("https://api.resend.com/emails",{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json","Idempotency-Key":"swatchwell-contract-"+id},body:claim.body});
    if(!r.ok)return "pending";
    const body=await r.json();
    if(typeof body?.id!=="string"||!uuid.test(body.id))return "pending";
    const finished=await admin.rpc("finish_contract_notice",{p_id:id,p_claim:claim.claim,p_provider_id:body.id});
    return !finished.error&&finished.data===true?"accepted":"pending";
  }catch{return "pending";}
}
