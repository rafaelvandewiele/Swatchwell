// Validate the complete Stripe list before making a decision from it.
// Swatchwell uses dedicated customers for its one subscription product.
type R=Record<string,unknown>;
export type StripeOwner={userId:string;customerId:string;livemode:boolean};
const record=(x:unknown):R|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as R:null;
const id=(x:unknown,prefix:string):x is string=>typeof x==="string"&&x.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(x)&&x.length>prefix.length;
const ref=(x:unknown)=>typeof x==="string"?x:record(x)?.id;
function list(value:unknown,owner:StripeOwner,kind:"checkout.session"|"subscription"):R[]|null{
  const page=record(value);
  if(!page||page.object!=="list"||page.has_more!==false||!Array.isArray(page.data)||page.data.length>100||!id(owner.customerId,"cus_")||!owner.userId||typeof owner.livemode!=="boolean")return null;
  const rows:R[]=[],seen=new Set<string>();
  for(const entry of page.data){
    const row=record(entry),metadata=record(row?.metadata);
    if(!row||row.object!==kind||!id(row.id,kind==="subscription"?"sub_":"cs_")||seen.has(row.id)||ref(row.customer)!==owner.customerId||row.livemode!==owner.livemode||!metadata)return null;
    if(kind==="subscription"){
      if(metadata.user_id!==owner.userId||typeof row.status!=="string"||!["active","trialing","past_due","unpaid","incomplete","paused","canceled","incomplete_expired"].includes(row.status))return null;
    }else{
      // Historical sessions created by the original implementation may lack
      // both ownership fields. Their verified customer is sufficient evidence
      // for history and deletion, but never for returning an open Checkout URL.
      if(row.mode!=="subscription"||typeof row.status!=="string"||!["open","complete","expired"].includes(row.status)||
        metadata.user_id!==undefined&&metadata.user_id!==null&&metadata.user_id!==owner.userId||
        row.client_reference_id!==undefined&&row.client_reference_id!==null&&row.client_reference_id!==owner.userId||
        typeof row.created!=="number"||!Number.isSafeInteger(row.created)||row.created<=0)return null;
    }
    seen.add(row.id);rows.push(row);
  }
  return rows;
}
export function verifiedCheckoutRows(value:unknown,owner:StripeOwner){return list(value,owner,"checkout.session");}
export function verifiedSubscriptionRows(value:unknown,owner:StripeOwner){return list(value,owner,"subscription");}
export function completedCheckoutSubscriptionsExist(sessions:readonly R[],subscriptions:readonly R[]):boolean{
  const ids=new Set(subscriptions.map(s=>s.id));
  return sessions.every(s=>s.status!=="complete"||id(ref(s.subscription),"sub_")&&ids.has(ref(s.subscription)));
}
