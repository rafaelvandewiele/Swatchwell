// Swatchwell currently sells one recurring subscription item.
// Stripe Basil and later put billing periods on the item, not the parent.
// Never replace a known paid period with null or an ambiguous date.
type RecordValue = Record<string, unknown>;
const record = (value:unknown):RecordValue|null => value!==null&&typeof value==="object"&&!Array.isArray(value)?value as RecordValue:null;
const statuses=new Set(["active","trialing","past_due","unpaid","incomplete","paused","canceled","incomplete_expired"]);
const required=new Set(["active","trialing","past_due","unpaid"]);

function timestamp(value:unknown):number|null{
  if(value===null||value===undefined)return null;
  if(typeof value!=="number"||!Number.isSafeInteger(value)||value<=0||value>253402300799)throw new Error("invalid_billing_period");
  return value;
}
function pair(value:RecordValue):[number|null,number|null]{
  const start=timestamp(value.current_period_start),end=timestamp(value.current_period_end);
  if((start===null)!==(end===null)||start!==null&&end!==null&&end<=start)throw new Error("invalid_billing_period");
  return [start,end];
}
export function readStripeSubscriptionPeriod(value:unknown):{start:string|null;end:string|null}{
  const subscription=record(value);
  if(!subscription||typeof subscription.status!=="string"||!statuses.has(subscription.status))throw new Error("invalid_subscription_status");
  const legacy=pair(subscription);
  const items=record(subscription.items);
  let modern:[number|null,number|null]=[null,null];
  if(subscription.items!==undefined&&subscription.items!==null){
    if(!items||items.has_more!==false||!Array.isArray(items.data)||items.data.length!==1)throw new Error("ambiguous_subscription_items");
    const item=record(items.data[0]);
    if(!item)throw new Error("invalid_subscription_item");
    modern=pair(item);
  }
  if(modern[0]!==null&&legacy[0]!==null&&(modern[0]!==legacy[0]||modern[1]!==legacy[1]))throw new Error("conflicting_billing_period");
  const [start,end]=modern[0]!==null?modern:legacy;
  if(required.has(subscription.status)&&start===null)throw new Error("missing_billing_period");
  return {start:start===null?null:new Date(start*1000).toISOString(),end:end===null?null:new Date(end*1000).toISOString()};
}
