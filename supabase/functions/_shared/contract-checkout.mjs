// Candidate orchestration. Only call from verified server-side billing handlers
// after account ownership, current provider mode and catalogue price are checked.
import {buildContractPacket,validateContractProfile} from "./contract-packet.mjs";
import {contractAttemptDigest,dispatchContractNotice} from "./contract-outbox.mjs";
import {attachContractBinding,reusableContractCheckout,buildPaidContractNotice} from "./contract-order.mjs";
import {precontractSubjects as subject} from "./contract-notice-subjects.mjs";
import {recoveryArgs,selectRecoveryAttempt,precheckoutDeliveryState} from "./contract-recovery.mjs";
// Recording a support proposal does not send mail or authorize any payment.
async function requestRecovery(admin,args,status){
 if(args){try{await admin.rpc("request_contract_checkout_recovery",args);}catch{/* keep checkout closed */}}
 return {status};
}
const hex=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validId=(x,prefix)=>typeof x==="string"&&x.length<=150&&x.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(x);
const validEmail=x=>typeof x==="string"&&x.length<=254&&/^[^@\s]+@[^@\s]+$/.test(x);
const emailMatches=(a,b)=>validEmail(a)&&validEmail(b)&&a.toLowerCase()===b.toLowerCase();
const validOwner=o=>o&&typeof o.livemode==="boolean"&&typeof o.user_id==="string"&&uuid.test(o.user_id)&&validId(o.customer_id,"cus_")&&validId(o.priceId,"price_");
export function configuredContractProfile(raw,now=Date.now()){
 try{const p=typeof raw==="string"&&raw.length<=100000?JSON.parse(raw):null;return validateContractProfile(p,now)?p:null;}catch{return null;}
}
async function readPacket(admin,owner,attempt){
 if(!validOwner(owner)||typeof attempt!=="string"||!hex.test(attempt))return null;
 const {data,error}=await admin.rpc("read_contract_packet",{p_attempt:attempt,p_livemode:owner.livemode,p_user:owner.user_id,p_customer:owner.customer_id});
 if(error||!data||data.attempt!==attempt||data.livemode!==owner.livemode||data.user_id!==owner.user_id||data.customer_id!==owner.customer_id)return null;
 return {...data,priceId:owner.priceId};
}
export async function prepareContractCheckout(admin,owner,checkoutKey,profile,language,verifiedEmail,stripeEmail,resendKey,request=fetch,now=Date.now(),leaseId){
 if(!validOwner(owner)||!emailMatches(verifiedEmail,stripeEmail)||!validateContractProfile(profile,now)||!Object.hasOwn(subject,language)||!resendKey)return {status:"unverified"};
 try{
   const root=await contractAttemptDigest(checkoutKey),packet=await buildContractPacket(profile,language,now);
   const args=recoveryArgs(root,owner,leaseId,verifiedEmail,language,packet.sha256);
   const selected=await selectRecoveryAttempt(admin,args);
   if(selected.status==="recovery_required")return await requestRecovery(admin,args,"recovery_required");
   if(selected.status!=="selected")return {status:"unverified"};
   const attempt=selected.attempt;
   const {data,error}=await admin.rpc("stage_contract_notice",{p_attempt:attempt,p_livemode:owner.livemode,p_kind:"precontract",p_user:owner.user_id,p_customer:owner.customer_id,
     p_session:null,p_recipient:verifiedEmail,p_language:language,p_revision:packet.revision,p_packet_sha256:packet.sha256,p_subject:subject[language],p_text:packet.text});
   if(!error&&data?.status==="conflict")return await requestRecovery(admin,args,"recovery_required");
   if(error||data?.status!=="staged"||typeof data.id!=="string"||!hex.test(data.id))return {status:"unverified"};
   if(data.delivery==="failed")return await requestRecovery(admin,args,"delivery_failed");
   if(data.delivery!=="delivered"){
     const sent=await dispatchContractNotice(admin,data.id,resendKey,request);
     if(sent==="failed")return await requestRecovery(admin,args,"delivery_failed");
     if(sent!=="delivered"){
       const state=await precheckoutDeliveryState(admin,args,attempt);
       if(state==="failed")return await requestRecovery(admin,args,"delivery_failed");
       if(state==="exhausted")return await requestRecovery(admin,args,"recovery_required");
       if(state==="unverified")return {status:"unverified"};
       if(state!=="delivered")return {status:"awaiting_delivery"};
     }
   }
   const expected=await readPacket(admin,owner,attempt);
   if(!expected||expected.delivery!=="delivered"||expected.packet_sha256!==packet.sha256||expected.text!==packet.text||expected.language!==language||!emailMatches(expected.recipient,verifiedEmail))return {status:"unverified"};
   return {status:"ready",expected,recovery:args};
 }catch{return {status:"unverified"};}
}
export async function verifyReusedContractCheckout(admin,owner,session,verifiedEmail){
 try{
   const expected=await readPacket(admin,owner,session?.metadata?.contract_attempt);
   return !!expected&&emailMatches(expected.recipient,verifiedEmail)&&reusableContractCheckout(session,expected);
 }catch{return false;}
}
export function bindPreparedContract(form,prepared){
 if(prepared?.status!=="ready")throw Error("contract_information_unverified");
 attachContractBinding(form,prepared.expected);
}
// The caller must fetch the fresh verified Checkout and initial invoice.
// This function does not revoke or grant access, or issue financial actions.
// A failed confirmation is an incident to retry and resolve, not grounds
// for depriving someone who has already paid of their purchased service.
export async function confirmContractOrder(admin,owner,session,invoice,resendKey,request=fetch){
 const attempt=session?.metadata?.contract_attempt,digest=session?.metadata?.contract_sha256;
 if(attempt==null&&digest==null)return {status:"legacy"};
 if(!validOwner(owner)||typeof attempt!=="string"||!hex.test(attempt)||typeof digest!=="string"||!hex.test(digest))return {status:"incident"};
 try{
   const expected=await readPacket(admin,owner,attempt);
   if(!expected||expected.packet_sha256!==digest)return {status:"incident"};
   const args=await buildPaidContractNotice(expected,session,invoice);
   if(!args)return {status:"incident"};
   const {data,error}=await admin.rpc("stage_contract_notice",args);
   if(error||data?.status!=="staged"||typeof data.id!=="string"||!hex.test(data.id))return {status:"incident"};
   if(data.delivery==="failed")return {status:"delivery_failed"};
   if(data.delivery==="delivered")return {status:"delivered"};
   if(!resendKey)return {status:"pending"};
   const outcome=await dispatchContractNotice(admin,data.id,resendKey,request);
   return {status:outcome==="accepted"||outcome==="delivered"?outcome:outcome==="failed"?"delivery_failed":"pending"};
 }catch{return {status:"incident"};}
}
