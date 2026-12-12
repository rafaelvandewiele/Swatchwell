// Calls only known Stripe API paths using the existing mode-checked client.
// The caller has verified the event signature, customer mapping and lease.
import {stripeJson} from "./billing-sync.mjs";
import {stripeKeyMode,record} from "./billing-reconcile.mjs";
import {confirmContractOrder} from "./contract-checkout.mjs";
const id=(x,p)=>typeof x==="string"&&x.length>p.length&&x.length<=150&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x);
const tagged=x=>record(x)&&(x.contract_attempt!=null||x.contract_sha256!=null||x.contract_price!=null);
const checkoutEvent=type=>["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(type);
export function isTaggedContractEvent(event){
 const o=event?.data?.object;
 return !!o&&(checkoutEvent(event.type)?tagged(o.metadata):["invoice.paid","invoice.payment_succeeded"].includes(event.type)&&o.billing_reason==="subscription_create"&&tagged(o.parent?.subscription_details?.metadata??o.subscription_details?.metadata));
}
export async function recordContractIncident(admin,event,target,resolved){
 if(!isTaggedContractEvent(event))return true;
 try{
   const {data,error}=await admin.rpc("record_contract_payment_incident",{p_livemode:event.livemode,p_event:event.id,p_customer:target.customerId,p_subscription:target.subscriptionId,p_resolved:resolved});
   return !error&&data===true;
 }catch{return false;}
}
const matches=(s,owner,subscription)=>s?.object==="checkout.session"&&s.livemode===owner.livemode&&s.customer===owner.customer_id&&
 s.client_reference_id===owner.user_id&&s.metadata?.user_id===owner.user_id&&s.subscription===subscription&&s.mode==="subscription"&&id(s.id,owner.livemode?"cs_live_":"cs_test_");
export async function processContractPayment(admin,stripeKey,owner,event,target,resendKey,request=fetch){
 const o=event?.data?.object;
 if(!o||stripeKeyMode(stripeKey)!==owner.livemode||!id(target.subscriptionId,"sub_")||target.customerId!==owner.customer_id)return {status:"incident"};
 let session,invoice;
 try{
   if(checkoutEvent(event.type)){
     if(!tagged(o.metadata))return {status:"legacy"};
     if(!id(o.id,owner.livemode?"cs_live_":"cs_test_"))return {status:"incident"};
     session=await stripeJson(stripeKey,"checkout/sessions/"+encodeURIComponent(o.id),request);
     if(session.id!==o.id||!matches(session,owner,target.subscriptionId)||!tagged(session.metadata))return {status:"incident"};
     if(session.status==="complete"&&session.payment_status==="unpaid"&&event.type==="checkout.session.completed")return {status:"deferred"};
     if(!id(session.invoice,"in_"))return {status:"incident"};
     invoice=await stripeJson(stripeKey,"invoices/"+encodeURIComponent(session.invoice),request);
   }else if(["invoice.paid","invoice.payment_succeeded"].includes(event.type)&&o.billing_reason==="subscription_create"){
     // The initial invoice can precede checkout.session.completed. The
     // subscription metadata snapshot identifies only our new tagged sales.
     const meta=o.parent?.subscription_details?.metadata??o.subscription_details?.metadata;
     if(!tagged(meta))return {status:"legacy"};
     if(!id(o.id,"in_"))return {status:"incident"};
     invoice=await stripeJson(stripeKey,"invoices/"+encodeURIComponent(o.id),request);
     const list=await stripeJson(stripeKey,"checkout/sessions?subscription="+encodeURIComponent(target.subscriptionId)+"&limit=100",request);
     if(list.object!=="list"||list.has_more!==false||!Array.isArray(list.data)||list.data.length!==1)return {status:"incident"};
     session=list.data[0];
     if(!matches(session,owner,target.subscriptionId)||session.invoice!==o.id||!tagged(session.metadata))return {status:"incident"};
   }else return {status:"legacy"};
   return await confirmContractOrder(admin,owner,session,invoice,resendKey,request);
 }catch{return {status:"incident"};}
}
