import { describe,it,expect } from "vitest";
import { LIVE_CHECKOUT_PRICE_ID, LIVE_CHECKOUT_PRODUCT_ID, selectedCheckoutPrice, verifiedCheckoutPrice } from "./checkout-price.mjs";
const price={object:"price",id:LIVE_CHECKOUT_PRICE_ID,livemode:true,active:true,currency:"eur",unit_amount:299,type:"recurring",billing_scheme:"per_unit",custom_unit_amount:null,transform_quantity:null,recurring:{interval:"month",interval_count:1,usage_type:"licensed",meter:null},product:{object:"product",id:LIVE_CHECKOUT_PRODUCT_ID,active:true,livemode:true,name:"Swatchwell Premium"}};
describe("catalog checkout price",()=>{
  it("uses only the verified live price and an explicitly configured isolated sandbox price",()=>{
    expect(selectedCheckoutPrice(true,undefined)).toBe(LIVE_CHECKOUT_PRICE_ID);
    expect(selectedCheckoutPrice(true,LIVE_CHECKOUT_PRICE_ID)).toBe(LIVE_CHECKOUT_PRICE_ID);
    expect(selectedCheckoutPrice(true,"price_wrong")).toBeNull();
    expect(selectedCheckoutPrice(false,undefined)).toBeNull();
    expect(selectedCheckoutPrice(false,LIVE_CHECKOUT_PRICE_ID)).toBeNull();
    expect(selectedCheckoutPrice(false,"price_test_fixture")).toBe("price_test_fixture");
    expect(selectedCheckoutPrice(null,"price_test_fixture")).toBeNull();
  });
  it("accepts the exact active monthly EUR 2.99 catalog product",()=>{
    expect(verifiedCheckoutPrice(price,LIVE_CHECKOUT_PRICE_ID,true)).toBe(true);
    expect(verifiedCheckoutPrice({...price,id:"price_test_fixture",livemode:false,product:{...price.product,id:"prod_test_fixture",livemode:false}},"price_test_fixture",false)).toBe(true);
  });
  it("rejects unexpected price, currency, mode, amount, billing scheme and quantity transforms",()=>{
    for(const change of [{id:"price_wrong"},{active:false},{livemode:false},{currency:"usd"},{unit_amount:300},{type:"one_time"},{billing_scheme:"tiered"},{custom_unit_amount:{enabled:true}},{transform_quantity:{divide_by:2,round:"up"}}]){
      expect(verifiedCheckoutPrice({...price,...change},LIVE_CHECKOUT_PRICE_ID,true)).toBe(false);
    }
  });
  it("rejects wrong billing periods, usage types or missing recurrence",()=>{
    for(const recurring of [null,{...price.recurring,interval:"year"},{...price.recurring,interval_count:2},{...price.recurring,usage_type:"metered"},{...price.recurring,meter:"mtr_wrong"}])expect(verifiedCheckoutPrice({...price,recurring},LIVE_CHECKOUT_PRICE_ID,true)).toBe(false);
  });
  it("rejects mismatched, inactive or unexpanded products",()=>{
    for(const product of [null,LIVE_CHECKOUT_PRODUCT_ID,{...price.product,id:"prod_wrong"},{...price.product,active:false},{...price.product,livemode:false},{...price.product,name:"Other"}])expect(verifiedCheckoutPrice({...price,product},LIVE_CHECKOUT_PRICE_ID,true)).toBe(false);
  });
});
