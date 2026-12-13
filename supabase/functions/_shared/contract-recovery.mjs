// A recovery generation never changes the Stripe idempotency key. Only the
// private, authorised database selection can change the immutable mail attempt.
const hex=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const encoder=new TextEncoder();
const langs=new Set(["en","nl","fr","de"]);
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(text))),x=>x.toString(16).padStart(2,"0")).join("");
const validEmail=x=>typeof x==="string"&&x.length<=254&&/^[^@\s]+@[^@\s]+$/.test(x);
const validOwner=o=>o&&typeof o.livemode==="boolean"&&typeof o.user_id==="string"&&uuid.test(o.user_id)&&
  typeof o.customer_id==="string"&&o.customer_id.length<=150&&/^cus_[A-Za-z0-9_]+$/.test(o.customer_id);
export function recoveryArgs(root,owner,leaseId,recipient,language,packetSha256){
 if(typeof root!=="string"||!hex.test(root)||!validOwner(owner)||typeof leaseId!=="string"||!uuid.test(leaseId)||
   !validEmail(recipient)||!langs.has(language)||typeof packetSha256!=="string"||!hex.test(packetSha256))return null;
 return {p_root:root,p_livemode:owner.livemode,p_user:owner.user_id,p_customer:owner.customer_id,p_lease:leaseId,
   p_recipient:recipient,p_language:language,p_digest:packetSha256};
}
export async function selectRecoveryAttempt(admin,args){
 if(!args)return {status:"unverified"};
 try{
   const {data,error}=await admin.rpc("select_contract_checkout_attempt",args);
   if(error||!data)return {status:"unverified"};
   if(data.status==="recovery_required")return {status:"recovery_required"};
   if(data.status!=="selected"||typeof data.attempt!=="string"||!hex.test(data.attempt))return {status:"unverified"};
   return {status:"selected",attempt:data.attempt};
 }catch{return {status:"unverified"};}
}
export async function precheckoutDeliveryState(admin,args,attempt){
 if(!args||typeof attempt!=="string"||!hex.test(attempt))return "unverified";
 try{
   const {data,error}=await admin.rpc("contract_precheckout_state",{...args,p_attempt:attempt});
   return !error&&["pending","delivered","failed","exhausted"].includes(data)?data:"unverified";
 }catch{return "unverified";}
}
export async function reserveCheckoutBinding(admin,args,attempt,form){
 if(!args||typeof attempt!=="string"||!hex.test(attempt)||!(form instanceof URLSearchParams))return false;
 const keys=Array.from(form.keys());
 if(new Set(keys).size!==keys.length||keys.length===0||form.get("metadata[contract_attempt]")!==attempt||
   form.get("metadata[contract_sha256]")!==args.p_digest||form.get("metadata[user_id]")!==args.p_user||
   form.get("client_reference_id")!==args.p_user||form.get("customer")!==args.p_customer||form.get("locale")!==args.p_language||
   form.get("subscription_data[metadata][contract_attempt]")!==attempt||form.get("subscription_data[metadata][contract_sha256]")!==args.p_digest||
   form.get("subscription_data[metadata][user_id]")!==args.p_user)return false;
 try{
   // Hash exactly the serialization used for the request, not a sorted copy.
   const bytes=form.toString();
   if(encoder.encode(bytes).length>16384)return false;
   const {data,error}=await admin.rpc("reserve_contract_checkout_binding",{...args,p_attempt:attempt,p_form_sha256:await digest(bytes)});
   return !error&&data==="reserved";
 }catch{return false;}
}
