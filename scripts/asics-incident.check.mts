// Explicit single-product incident diagnostic. No production credentials,
// no user data, no gallery sweep and no fallback around a retailer denial.
import {fetchRetailerProduct,RetailerHttpError} from "../supabase/functions/import-wardrobe-product/fetch-product.ts";
import {retailerUrl} from "../supabase/functions/import-wardrobe-product/product.ts";
import {userDirectedRetailerAccess} from "../supabase/functions/import-wardrobe-product/handler.ts";
const url="https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html";
const target=retailerUrl(url)!;
try{
 const result=await fetchRetailerProduct(target,async(input,init)=>{
   const response=await fetch(input,init);
   console.info("ASICS_HTTP",JSON.stringify({host:new URL(String(input)).hostname,status:response.status,mime:response.headers.get("content-type")}));
   return response;
 },userDirectedRetailerAccess);
 console.info("ASICS_RESULT",JSON.stringify({name:result.name,brand:result.brand,category:result.category,colors:result.colors,photo:!!result.image}));
}catch(error){
 console.info("ASICS_RESULT",JSON.stringify({error:error instanceof Error?error.name:"unknown",upstreamStatus:error instanceof RetailerHttpError?error.status:undefined}));
}
