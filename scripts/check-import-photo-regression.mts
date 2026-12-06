// Opt-in public reproduction of the reported olive merino import. No login,
// Supabase credentials, production quota or customer changes.
import { fetchRetailerProduct, getRetailerResponse, readBoundedPrefix } from "../supabase/functions/import-wardrobe-product/fetch-product.ts";
import { parseProduct, retailerUrl } from "../supabase/functions/import-wardrobe-product/product.ts";
import { inspectPhoto } from "../supabase/functions/import-wardrobe-product/image-quality.ts";
import assert from "node:assert/strict";
const link="https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html";
const target=retailerUrl(link)!;
const signal=AbortSignal.timeout(14000);
const summary=(url:string)=>{const u=new URL(url);return {file:u.pathname.split("/").pop(),params:Object.fromEntries([...u.searchParams].filter(([key])=>["sw","sh","w","h","width","height","q","quality","sfrm","sm"].includes(key)))};};
let page;
try{page=await getRetailerResponse(target.url,target.retailer,false,signal,fetch);}
catch(error){console.log("LIVE PHOTO UNAVAILABLE:",error instanceof Error?error.message:"request failed");process.exit(2);}
const {bytes,truncated}=await readBoundedPrefix(page.response,2_500_000);
const html=new TextDecoder().decode(bytes);
const product=parseProduct(html,page.url,{requireExplicitIdentity:truncated});
assert.ok(product,"Exact retailer product could not be parsed");
console.log("LIVE PRODUCT:",JSON.stringify({name:product.name,category:product.category,colors:product.colors,truncated,ranked:product.imageUrls.map(summary)}));
const pageHeaders={"content-type":"text/html"};
const requests:{url:string;status:number;contentType:string}[]=[];
const diagnosticFetch:typeof fetch=async(input,init)=>{
  const u=new URL(String(input));
  if(u.href===target.url.href)return new Response(bytes,{headers:pageHeaders});
  const response=await fetch(input,init);
  requests.push({url:u.href,status:response.status,contentType:response.headers.get("content-type")??""});
  return response;
};
const result=await fetchRetailerProduct(target,diagnosticFetch);
assert.ok(result.image,"No suitable full-size image for the reported product");
const size=inspectPhoto(Uint8Array.from(atob(result.image.base64),c=>c.charCodeAt(0)),result.image.contentType);
assert.ok(size,"Selected photo did not pass size validation");
console.log("LIVE PHOTO PASS:",JSON.stringify({name:result.name,size,mime:result.image.contentType,imageRequests:requests.map(x=>({...summary(x.url),status:x.status,contentType:x.contentType}))}));
