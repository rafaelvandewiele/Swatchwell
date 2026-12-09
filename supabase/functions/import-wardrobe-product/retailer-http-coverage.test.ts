import { describe,expect,it,vi } from "vitest";
import { retailers } from "./retailers";
import { createUserDirectedImportHandler } from "./handler";
import { jpegFixture } from "./image-fixtures";
import { shopifyProductEndpoint } from "./product";

const projectUrl="https://example.supabase.co";
const userId="11111111-2222-4333-8444-555555555555";
const config={projectUrl,anonKey:"test-anon",serviceKey:"test-service-role"};
const json=(value:unknown)=>new Response(JSON.stringify(value),{headers:{"content-type":"application/json"}});
const request=(url:string)=>new Request(projectUrl+"/functions/v1/import-wardrobe-product",{method:"POST",headers:{Authorization:"Bearer test-user-token","Content-Type":"application/json",Origin:"https://swatchwell.veyca.dev"},body:JSON.stringify({url,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true})});
describe("Individual retailer HTTP and image regression tests (synthetic only)",()=>{
  it.each(Object.entries(retailers))("%s returns a validated photo and handles source and image denial",async(id,shop)=>{
    const page=new URL("https://"+shop.pages[0]+(shop.shopify?"/products/fixture-blue-shirt?variant=102":id==="zalando"?"/fixture-blue-shirt-qs122d0j2-k11.html":"/fixture-blue-shirt"));
    const host=shop.images.find(host=>!["cdn.media.amplience.net","assets.digitalcontent.marksandspencer.app","assets.footlocker.com","media.mayerline.be","media.mango.com","image1.lacoste.com","cdn.aboutstatic.com","xcdn.next.co.uk","imageseu.lee.com","imageseu.wrangler.com","assets.thenorthface.eu","media.columbia.com","static.kiabi.be","assets.vans.eu","assets.timberland.eu","images.hackett.com","cdn.sarenza.cloud"].includes(host))??shop.pages[0];
    const image="https://"+host+"/fixtures/ART123456_blue_packshot_front_01.jpg";
    const endpoint=shopifyProductEndpoint(page,id)?.href??page.href;
    const product=()=>shop.shopify?json({id:123,handle:"fixture-blue-shirt",title:"Blue shirt",vendor:"Example",type:"Shirt",options:[{name:"Color",position:1,values:["Blue"]}],variants:[{id:102,options:["Blue"],featured_image:{src:image}}],featured_image:image,images:[image]}):new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",brand:"Example",color:"Blue",url:page.href,image})+'</script>',{headers:{"content-type":"text/html"}});
    for(const mode of ["success","source-denied","photo-denied"] as const){
      const fetcher=vi.fn<typeof fetch>().mockImplementation(async(input,init)=>{
        const url=String(input);
        if(url===projectUrl+"/auth/v1/user")return json({id:userId,email_confirmed_at:"2026-12-01T10:00:00Z"});
        if(url===projectUrl+"/rest/v1/rpc/reserve_wardrobe_import")return json(true);
        expect(new Headers(init?.headers).get("authorization")).toBeNull();
        expect(new Headers(init?.headers).get("apikey")).toBeNull();
        if(url===endpoint)return mode==="source-denied"?new Response(null,{status:403}):product();
        if(url===image)return mode==="photo-denied"?new Response(null,{status:403}):new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}});
        throw Error("Unexpected fixture request: "+url);
      });
      const response=await createUserDirectedImportHandler(config,fetcher)(request(page.href));
      const body=await response.json();
      if(mode==="source-denied"){
        expect(body).toMatchObject({error:"retailer_unavailable",reason:"access_denied"});
        expect(fetcher.mock.calls.map(call=>String(call[0]))).not.toContain(image);
      }else{
        expect(response.status).toBe(200);
        expect(body).toMatchObject({name:"Blue shirt",category:"Shirts",image:mode==="success"?{contentType:"image/jpeg",base64:Buffer.from(jpegFixture()).toString("base64")}:null});
        if(mode==="photo-denied")expect(body.photoStatus).toBe("restricted");
      }
      expect(fetcher.mock.calls.map(call=>String(call[0]))).toEqual([projectUrl+"/auth/v1/user",projectUrl+"/rest/v1/rpc/reserve_wardrobe_import",endpoint,...(mode==="source-denied"?[]:[image])]);
    }
  });
});
