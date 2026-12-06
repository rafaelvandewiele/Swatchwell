// Suspended: live photo/metadata QA needs separately reviewed rights.
// A workflow label or environment flag is not an authorisation.
// Actual returned bytes, not just a filename ranking. This opt-in test
// uses the three public products whose model-free views were seen in #362.
import {describe,it,expect} from "vitest";
import {createHash} from "node:crypto";
import {retailerUrl} from "./product";
import {fetchRetailerProduct,readBounded} from "./fetch-product";
import {inspectRasterImage,isFullSizeProductPhoto} from "./image-quality";
const cases=[
  ["noexcess","https://no-excess.com/products/sedoc-travel-shirt-dark-brown","33410885SN_042_5.jpg"],
  ["zeb","https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop","12289361_NAVY_20BLAZER_20AOP_5.jpg"],
  ["scotchsoda","https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check","185088_270_S_10_FNT_61816e11-9e3a-4bf7-a71d-860c28f1825d.png"],
] as const;
const hash=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
describe.skip("visually reviewed exact product imports",()=>{
  it.concurrent.each(cases)("%s returns the full model-free front",async(id,source,filename)=>{
    const seen=new Map<string,string>();
    const fetcher:typeof fetch=async(input,init)=>{
      const response=await fetch(input,init);
      const type=response.headers.get("content-type")??"";
      if(response.ok&&/^image\/(?:jpeg|jpg|pjpeg|png|webp)(?:;|$)/i.test(type)){
        const bytes=await readBounded(response,2_000_000);
        seen.set(hash(bytes),new URL(String(input)).pathname.split("/").pop()??"");
        const headers=new Headers(response.headers);headers.delete("content-encoding");headers.set("content-length",String(bytes.length));
        return new Response(bytes,{status:response.status,headers});
      }
      return response;
    };
    const result=await fetchRetailerProduct(retailerUrl(source,id)!,fetcher);
    expect(result.image).not.toBeNull();
    const bytes=Buffer.from(result.image!.base64,"base64"),size=inspectRasterImage(bytes);
    const selected=seen.get(hash(bytes));
    console.info("VISUAL_IMPORT",JSON.stringify({id,selected,dimensions:size,bytes:bytes.length}));
    expect(selected).toBe(filename);
    expect(isFullSizeProductPhoto(size)).toBe(true);
  },20000);
});
