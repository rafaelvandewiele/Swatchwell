// Suspended: live photo/metadata QA needs separately reviewed rights.
// A workflow label or environment flag is not an authorisation.
import { describe,it } from "vitest";
import { retailerUrl,parseShopifyProduct } from "./product";
import { getRetailerResponse,readBounded } from "./fetch-product";

// Observed public product URLs from the live retailer audit, not guessed
// products. Probe the documented public Product Ajax route without enabling
// it in production or bypassing an access-denied/rate-limited response.
const candidates=[
  ["dstrezzed","https://www.dstrezzed.com/products/ben-polo"],
  ["scotchsoda","https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check"],
  ["armedangels","https://www.armedangels.com/fr-fr/products/rib-knit-sweater-frosted-rose"],
  ["noexcess","https://no-excess.com/products/sedoc-travel-shirt-dark-brown"],
  ["zeb","https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop"],
] as const;
describe.skip("explicit public gallery route diagnostics",()=>{
  it.concurrent.each(candidates)("%s",async(id,source)=>{
    try{
      const page=new URL(source);
      if(!retailerUrl(page.href,id))throw Error("Unsupported host");
      const endpoint=new URL(page.href);endpoint.pathname=endpoint.pathname.replace(/\/$/,"")+".js";
      endpoint.search="";endpoint.hash="";
      const {response}=await getRetailerResponse(endpoint,id,false,AbortSignal.timeout(9000),fetch,"application/json");
      const mime=response.headers.get("content-type")??"";
      if(!/^(?:application\/(?:json|javascript|x-javascript)|text\/(?:javascript|json))(?:;|$)/i.test(mime)){
        await response.body?.cancel();
        console.info("SHOPIFY_PROBE",JSON.stringify({id,status:"non_json",mime}));return;
      }
      const raw=JSON.parse(new TextDecoder().decode(await readBounded(response,1_500_000)));
      const parsed=parseShopifyProduct(raw,page);
      const variantIds=Array.isArray(raw?.variants)?raw.variants.map((item:{id?:unknown})=>item?.id).filter((value:unknown)=>/^\d+$/.test(String(value))):[];
      const urls=(parsed?.imageUrls??[]).map(value=>{const url=new URL(value);return{host:url.hostname,file:url.pathname.split("/").pop()};});
      const allImages=Array.isArray(raw?.images)?raw.images.slice(0,12).map((value:unknown)=>{
        const src=typeof value==="string"?value:typeof value==="object"&&value!==null?String((value as {src?:unknown}).src??""):"";
        try{const u=new URL(src,page);return {host:u.hostname,file:u.pathname.split("/").pop()};}catch{return null;}
      }):[];
      console.info("SHOPIFY_PROBE",JSON.stringify({id,status:parsed?"exact_product":"unproven_product",name:parsed?.name,category:parsed?.category,colors:parsed?.colors,variantCount:variantIds.length,mediaCount:Array.isArray(raw?.media)?raw.media.length:0,images:allImages,ranked:urls}));
    }catch(error){console.info("SHOPIFY_PROBE",JSON.stringify({id,status:"unavailable",error:error instanceof Error?error.message:"unknown"}));}
  },12_000);
});
