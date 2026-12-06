// Explicit public retailer reproduction; no Supabase credentials or writes.
import assert from "node:assert/strict";
import {fetchRetailerProduct,readBoundedPrefix} from "../supabase/functions/import-wardrobe-product/fetch-product.ts";
import {retailerUrl,parseProduct} from "../supabase/functions/import-wardrobe-product/product.ts";
import {inspectRasterImage,isFullSizeProductPhoto} from "../supabase/functions/import-wardrobe-product/image-quality.ts";
const url="https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html";
const get:typeof fetch=async(input,init)=>{
 const response=await fetch(input,init);
 console.log("Retailer response",response.status,new URL(String(input)).pathname.slice(-150));
 if(response.ok&&/text\/html|application\/xhtml\+xml/i.test(response.headers.get("content-type")??"")){
  const {bytes,truncated}=await readBoundedPrefix(response,2_500_000);
  const parsed=parseProduct(new TextDecoder().decode(bytes),new URL(String(input)),{requireExplicitIdentity:truncated});
  console.log("Ranked product photos",JSON.stringify(parsed?.imageUrls.map(x=>new URL(x).pathname.slice(-100))??[]));
  const headers=new Headers(response.headers);headers.delete("content-encoding");headers.set("content-length",String(bytes.length));
  return new Response(bytes,{status:response.status,headers});
 }
 return response;
};
const result=await fetchRetailerProduct(retailerUrl(url)!,get);
assert.ok(new URL(result.sourceUrl).pathname.endsWith("/KNJ0432OLV.html"),"Wrong product");
assert.equal(result.category,"Sweaters");
assert.ok(result.image,"Retailer did not provide an eligible original/full-size photo");
const info=inspectRasterImage(Uint8Array.from(atob(result.image.base64),c=>c.charCodeAt(0)));
assert.ok(isFullSizeProductPhoto(info));
console.log("PASS exact reported article",JSON.stringify({name:result.name,dimensions:info,encodedBytes:atob(result.image.base64).length}));
