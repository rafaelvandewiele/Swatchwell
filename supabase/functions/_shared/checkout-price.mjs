// Public Stripe catalog identifiers, not credentials. The existing paid subscription
// has an older price; this selection applies ONLY to new Checkout sessions.
export const LIVE_CHECKOUT_PRICE_ID = "price_1UagPwET0AdWrKcT9xk02H4R";
export const LIVE_CHECKOUT_PRODUCT_ID = "prod_VbuEjCzLS5iBeU";

export function selectedCheckoutPrice(mode,configuredId){
  // Live defaults to the verified catalog price. An accidental sandbox ID
  // or unreviewed live override must not change the amount charged.
  if(mode===true)return configuredId==null||configuredId===""||configuredId===LIVE_CHECKOUT_PRICE_ID?LIVE_CHECKOUT_PRICE_ID:null;
  if(mode===false)return typeof configuredId==="string"&&/^price_[A-Za-z0-9_]+$/.test(configuredId)&&configuredId!==LIVE_CHECKOUT_PRICE_ID?configuredId:null;
  return null;
}

export function verifiedCheckoutPrice(value,expectedId,mode){
  if(typeof mode!=="boolean"||typeof expectedId!=="string"||!/^price_[A-Za-z0-9_]+$/.test(expectedId)||!value||typeof value!=="object"||Array.isArray(value))return false;
  const product=value.product, recurring=value.recurring;
  return value.object==="price"&&value.id===expectedId&&value.livemode===mode&&value.active===true&&
    value.currency==="eur"&&value.unit_amount===299&&value.type==="recurring"&&value.billing_scheme==="per_unit"&&
    value.custom_unit_amount==null&&value.transform_quantity==null&&
    recurring?.interval==="month"&&recurring.interval_count===1&&recurring.usage_type==="licensed"&&recurring.meter==null&&
    product?.object==="product"&&typeof product.id==="string"&&/^prod_[A-Za-z0-9_]+$/.test(product.id)&&
    product.active===true&&product.livemode===mode&&product.name==="Swatchwell Premium"&&
    (mode===false||(expectedId===LIVE_CHECKOUT_PRICE_ID&&product.id===LIVE_CHECKOUT_PRODUCT_ID));
}
