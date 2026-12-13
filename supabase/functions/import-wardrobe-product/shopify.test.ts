import { jpegFixture } from "./image-fixtures";
import { describe, expect, it, vi } from "vitest";
import { retailerUrl, shopifyProductEndpoint, parseShopifyProduct, isProductPhotoResponse } from "./product";
import { fetchRetailerProduct as importWithRights } from "./fetch-product";

const url = new URL("https://colorfulstandard.com/en-be/products/oxford-shirt?variant=102");
const sample = {
  id: 123, handle: "oxford-shirt", title: "Organic Oxford Shirt", vendor: "Example", type: "Shirt",
  options: [{name:"Color", position: 1, values: ["Red", "Polar Blue"]}, {name:"Size", position: 2, values: ["S", "M"]}],
  variants: [{id: 101, options: ["Red","S"], featured_image: {src: "//cdn.shopify.com/red.jpg"}}, {id: 102, options: ["Polar Blue","M"], featured_image: {src: "//cdn.shopify.com/blue.jpg"}}],
  featured_image: "//cdn.shopify.com/red.jpg",
  images: ["//cdn.shopify.com/red.jpg", "//cdn.shopify.com/blue.jpg"],
};
describe("Shopify public product API", () => {
  it("uses a locale-aware product endpoint only on explicitly configured Shopify stores", () => {
    expect(shopifyProductEndpoint(url, "colorfulstandard")?.href).toBe("https://colorfulstandard.com/en-be/products/oxford-shirt.js");
    expect(shopifyProductEndpoint(url, "zara")).toBeNull();
    expect(shopifyProductEndpoint(new URL("https://colorfulstandard.com/collections/all"), "colorfulstandard")).toBeNull();
  });
  it("uses selected variant colours and photos without mixing unrelated variants", () => {
    expect(parseShopifyProduct(sample, url)).toMatchObject({ name: "Organic Oxford Shirt", category: "Shirts", colors: ["#A9C9E9"], imageUrls: ["https://cdn.shopify.com/blue.jpg"] });
    expect(parseShopifyProduct(sample, new URL("https://colorfulstandard.com/products/oxford-shirt"))).toMatchObject({ colors: [], imageUrls: [] });
    expect(parseShopifyProduct(sample, new URL("https://colorfulstandard.com/products/another-shirt"))).toBeNull();
    expect(parseShopifyProduct({ ...sample, handle: "oxford-polar-blue", options: [{name:"Size", values:["S","M"]}] }, new URL("https://colorfulstandard.com/products/oxford-polar-blue"))?.colors).toEqual(["#A9C9E9"]);
  });
  it("leaves an unknown or unrecognised Shopify colour variant for manual review", () => {
    const variants = [{id:101,options:["Red","S"],featured_image:{src:"//cdn.shopify.com/red.jpg"}},{id:102,options:["Mystery shade","M"],featured_image:{src:"//cdn.shopify.com/blue.jpg"}}];
    const value = {...sample,title:"Red Oxford Shirt",options:[{name:"Color",position:1,values:["Red","Mystery shade"]}],variants};
    expect(parseShopifyProduct(value,new URL(url.href.replace("102","999")))).toMatchObject({colors:[],imageUrls:[]});
    expect(parseShopifyProduct(value,url)).toMatchObject({colors:[],imageUrls:["https://cdn.shopify.com/blue.jpg"]});
  });
  it("keeps a legitimate product photo whose name contains a clothing construction term", () => {
    const product = { ...sample, title:"Open Collar Shirt", options:[{name:"Size",values:["S","M"]}],
      featured_image:"//cdn.shopify.com/Organic_Collar_Shirt_White_1.jpg",
      images:["//cdn.shopify.com/Organic_Collar_Shirt_White_1.jpg"], variants:[] };
    expect(parseShopifyProduct(product,new URL("https://colorfulstandard.com/products/oxford-shirt"))?.imageUrls).toEqual(["https://cdn.shopify.com/Organic_Collar_Shirt_White_1.jpg"]);
  });
  it("fetches JSON then imports only an allowlisted verified product photo", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(sample), {headers: {"content-type": "text/javascript; charset=utf-8"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(), {headers: {"content-type": "image/jpeg"}}));
    expect(await fetchRetailerProduct(retailerUrl(url.href)!, request)).toMatchObject({ colors: ["#A9C9E9"], image: {contentType:"image/jpeg"} });
    expect(request.mock.calls[0][0]).toBe("https://colorfulstandard.com/en-be/products/oxford-shirt.js");
    expect(request.mock.calls[1][0]).toBe("https://cdn.shopify.com/blue.jpg");
  });
});

describe("Shopify model-free photo selection", () => {
  it("uses explicit same-colour variant images without admitting another colour", () => {
    const data={...sample,options:[{name:"Color",position:1,values:["Red","Polar Blue"]}],variants:[
      {id:101,options:["Red"],featured_image:{src:"//cdn.shopify.com/red-packshot-front.jpg"}},
      {id:102,options:["Polar Blue"],featured_image:{src:"//cdn.shopify.com/opaque-blue-1.jpg",alt:"Front view on model"}},
      {id:103,options:["Polar Blue"],featured_image:{src:"//cdn.shopify.com/opaque-blue-2.jpg",alt:"Packshot, front view"}},
    ],images:["//cdn.shopify.com/red-packshot-front.jpg","//cdn.shopify.com/unassigned-packshot.jpg"]};
    expect(parseShopifyProduct(data,url)?.imageUrls).toEqual(["https://cdn.shopify.com/opaque-blue-2.jpg","https://cdn.shopify.com/opaque-blue-1.jpg"]);
    expect(parseShopifyProduct(data,new URL(url.href.replace("102","999")))?.imageUrls).toEqual([]);
  });
  it("ranks product image descriptions and media alt text for a single-colour gallery", () => {
    const data={...sample,options:[{name:"Color",position:1,values:["Polar Blue"]}],variants:[],
      featured_image:"//cdn.shopify.com/image-a.jpg",
      images:["//cdn.shopify.com/image-a.jpg","//cdn.shopify.com/image-b.jpg"],
      media:[
        {media_type:"image",src:"//cdn.shopify.com/image-a.jpg",alt:"Mannequin front view"},
        {media_type:"image",preview_image:{src:"//cdn.shopify.com/image-b.jpg"},alt:"Product only, front view"},
        {media_type:"video",preview_image:{src:"//cdn.shopify.com/video.jpg"},alt:"Packshot front"},
      ]};
    expect(parseShopifyProduct(data,new URL(url.href.split("?")[0]))?.imageUrls).toEqual(["https://cdn.shopify.com/image-b.jpg","https://cdn.shopify.com/image-a.jpg"]);
  });
});


it("ranks explicit image-to-variant mappings without guessing a shared parent gallery",()=>{
  const data={...sample,images:[
    {src:"//cdn.shopify.com/blue-packshot-front.jpg",variant_ids:[102],alt:"Product only, front view"},
    {src:"//cdn.shopify.com/red-packshot-front.jpg",variant_ids:[101]},
    {src:"//cdn.shopify.com/mixed-packshot-front.jpg",variant_ids:[101,102]},
    {src:"//cdn.shopify.com/unknown-packshot-front.jpg",variant_ids:[999]},
    {src:"//cdn.shopify.com/conflict-front.jpg",variant_ids:[102]},
  ],media:[
    {media_type:"image",src:"//cdn.shopify.com/conflict-front.jpg",variant_ids:[101]},
    {media_type:"image",src:"//cdn.shopify.com/blue.jpg",alt:"Model front view"},
  ]};
  expect(parseShopifyProduct(data,url)?.imageUrls).toEqual(["https://cdn.shopify.com/blue-packshot-front.jpg","https://cdn.shopify.com/blue.jpg"]);
  expect(parseShopifyProduct(data,new URL(url.href.replace("102","999")))?.imageUrls).toEqual([]);
});


describe("verified Dstrezzed colour-specific flatshot galleries",()=>{
  const page=new URL("https://www.dstrezzed.com/products/ben-polo");
  const root="//cdn.shopify.com/s/files/1/0123/4567/8910/files/";
  const url=(colour:string,view:string)=>root+"406815_"+colour+"_"+view+".jpg?v=1796560000";
  const front=url("107","2_halfbody_front_1"),flat=url("107","8_flatshot"),navy=url("627","2_halfbody_front_1"),navyFlat=url("627","8_flatshot");
  const data={id:12345,handle:"ben-polo",title:"Ben Polo",type:"Polo",vendor:"Dstrezzed",
    options:[{name:"Colour",position:1,values:["Silver Birch","Navy"]},{name:"Size",position:2,values:["S","M"]}],
    variants:[{id:101,options:["Silver Birch","S"],featured_image:{src:front}},{id:102,options:["Silver Birch","M"],featured_image:{src:front}},
      {id:201,options:["Navy","S"],featured_image:{src:navy}}],
    featured_image:front,images:[front,url("107","3_fullbody_front"),url("107","4_fullbody_back"),flat,url("107","9_detail"),navy,navyFlat]};
  const abs=(value:string)=>new URL(value,page).href;
  it("uses the published default colour's flatshot, not another colour or a detail",()=>{
    expect(parseShopifyProduct(data,page)?.imageUrls).toEqual([flat,front,url("107","3_fullbody_front"),url("107","4_fullbody_back")].map(abs));
    expect(parseShopifyProduct(data,new URL(page.href+"?variant=201"))?.imageUrls).toEqual([navyFlat,navy].map(abs));
    expect(parseShopifyProduct(data,new URL(page.href+"?variant=999"))?.imageUrls).toEqual([]);
  });
  it("does not invent a default photo for generic opaque filenames or accept conflicting colour associations",()=>{
    const wrong={...data,images:[front,{src:flat,variant_ids:[201]},navy,navyFlat]};
    expect(parseShopifyProduct(wrong,page)?.imageUrls).toEqual([abs(front)]);
    const generic={...data,featured_image:root+"image.jpg",variants:[{id:1,options:["Silver Birch"],featured_image:{src:root+"image.jpg"}},{id:2,options:["Navy"],featured_image:{src:navy}}],images:[root+"image.jpg",flat,navyFlat]};
    expect(parseShopifyProduct(generic,page)?.imageUrls).toEqual([]);
  });
  it("only requests the verified flatshot bytes from the public product route",async()=>{
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify(data),{headers:{"content-type":"application/json"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    expect((await fetchRetailerProduct(retailerUrl(page.href)!,get)).image?.contentType).toBe("image/jpeg");
    expect(get.mock.calls.map(call=>call[0])).toEqual([page.href+".js",abs(flat)]);
  });
});


it("reads alternate image metadata fields from image-only Shopify media records",()=>{
  const page=new URL(url.href.split("?")[0]);
  const first="//cdn.shopify.com/opaque-a.jpg",second="//cdn.shopify.com/opaque-b.jpg";
  const data={...sample,options:[{name:"Color",position:1,values:["Polar Blue"]}],variants:[],
    featured_image:first,images:[first,second],media:[
      {media_type:"image",src:first,shot_type:"on model"},
      {media_type:"image",preview_image:{src:second,alt_text:"Product only"},view_type:"front"},
      {media_type:"video",preview_image:{src:"//cdn.shopify.com/video.jpg",alt_text:"Packshot"}},
    ]};
  expect(parseShopifyProduct(data,page)?.imageUrls).toEqual([new URL(second,page).href,new URL(first,page).href]);
});


it("prefers an explicitly labelled Shopify front over earlier back and side packshots",()=>{
  const page=new URL(url.href.split("?")[0]);
  const back="//cdn.shopify.com/opaque-a.jpg",side="//cdn.shopify.com/opaque-b.jpg",front="//cdn.shopify.com/opaque-c.jpg";
  const data={...sample,options:[{name:"Color",position:1,values:["Polar Blue"]}],variants:[],
    featured_image:back,images:[back,side,front],media:[
      {media_type:"image",src:back,image_type:"packshot",view_type:"back"},
      {media_type:"image",src:side,image_type:"packshot",view_type:"side"},
      {media_type:"image",src:front,image_type:"packshot",view_type:"front"},
    ]};
  expect(parseShopifyProduct(data,page)?.imageUrls).toEqual([front,back,side].map(value=>new URL(value,page).href));
});


it("honors true model and packshot flags on Shopify media and does not infer a packshot from false model metadata",()=>{
  const page=new URL(url.href.split("?")[0]);
  const model="//cdn.shopify.com/opaque-a.jpg",front="//cdn.shopify.com/opaque-b.jpg",unknown="//cdn.shopify.com/opaque-c.jpg";
  const data={...sample,options:[{name:"Color",position:1,values:["Polar Blue"]}],variants:[],featured_image:model,images:[model,front,unknown],
    media:[
      {media_type:"image",src:model,isModelImage:true,isPackshot:true,viewAngle:"front"},
      {media_type:"image",src:front,isPackshot:true,viewAngle:"front"},
      {media_type:"image",src:unknown,isOnModel:false}
    ]};
  expect(parseShopifyProduct(data,page)?.imageUrls).toEqual([front,unknown,model].map(value=>new URL(value,page).href));
});


describe("human-reviewed opaque photo identities",()=>{
  const cases=[
    {page:"https://no-excess.com/products/sedoc-travel-shirt-dark-brown",root:"//cdn.shopify.com/s/files/1/0572/3914/2572/files/",files:["33410885SN_042_1.jpg","33410885SN_042_2.jpg","33410885SN_042_3.jpg","33410885SN_042_4.jpg","33410885SN_042_5.jpg","33410885SN_042_6.jpg","33410885SN_042_7.jpg"],front:4,excluded:[6]},
    {page:"https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop",root:"//cdn.shopify.com/s/files/1/0862/1332/9239/files/",files:["12289361_NAVY_20BLAZER_20AOP.jpg","12289361_NAVY_20BLAZER_20AOP_2.jpg","12289361_NAVY_20BLAZER_20AOP_3.jpg","12289361_NAVY_20BLAZER_20AOP_4.jpg","12289361_NAVY_20BLAZER_20AOP_5.jpg"],front:4,excluded:[1,2]},
  ];
  it.each(cases)("prefers the verified exact packshot without generalizing the numeric index: $page",({page:source,root,files,front,excluded})=>{
    const page=new URL(source),images=files.map(name=>root+name+"?v=1796560000");
    const data={id:12345,handle:page.pathname.split("/").pop(),title:"Oxford Shirt",type:"Shirt",featured_image:images[0],images};
    const result=parseShopifyProduct(data,page)?.imageUrls;
    expect(result?.[0]).toBe(new URL(images[front],page).href);
    for(const index of excluded)expect(result).not.toContain(new URL(images[index],page).href);
    const other=new URL(page.href+"-other");
    expect(parseShopifyProduct({...data,handle:other.pathname.split("/").pop()},other)?.imageUrls[0]).toBe(new URL(images[0],other).href);
    const otherRoot=root.replace("/files/","/products/");
    const unverified=images.map(value=>value.replace(root,otherRoot));
    expect(parseShopifyProduct({...data,featured_image:unverified[0],images:unverified},page)?.imageUrls[0]).toBe(new URL(unverified[0],page).href);
  });
});


// Synthetic mocked fixtures only, never production permissions.
function fetchRetailerProduct(target:Parameters<typeof importWithRights>[0],fetcher:typeof fetch){return importWithRights(target,fetcher,()=>true);}

describe("explicit Shopify selectors and original product photos",()=>{
  const base="https://colorfulstandard.com/products/oxford-shirt";
  const blue="//cdn.shopify.com/blue.jpg",red="//cdn.shopify.com/red.jpg";
  const data={...sample,variants:[
    {...sample.variants[0],sku:"RED-S"},
    {...sample.variants[1],sku:"BLUE-M"},
    {id:103,sku:"BLUE-L",options:["Polar Blue","L"],featured_image:{src:blue}}
  ]};
  it("uses a published colour label or exact SKU, including case-insensitive selector keys",()=>{
    for(const query of ["?color=Polar%20Blue","?colour=polar-blue","?selectedcolor=Polar%20Blue","?VARIANT=102","?sku=BLUE-M","?variant=102&color=Polar%20Blue","?variant=102&sku=BLUE-M"]){
      expect(parseShopifyProduct(data,new URL(base+query))).toMatchObject({colors:["#A9C9E9"],imageUrls:[new URL(blue,base).href]});
    }
  });
  it("never substitutes a default colour for conflicting, repeated or unknown selectors",()=>{
    for(const query of ["?variant=102&color=red","?variant=102&sku=RED-S","?sku=UNKNOWN","?color=blue","?colorid=123","?variant=102&VARIANT=102","?colour=red&color=red","?variant=999"]){
      expect(parseShopifyProduct(data,new URL(base+query))).toMatchObject({colors:[],imageUrls:[]});
    }
    const duplicate={...data,variants:[...data.variants,{...data.variants[1]}]};
    expect(parseShopifyProduct(duplicate,new URL(base+"?variant=102"))).toMatchObject({colors:[],imageUrls:[]});
    const single={...data,options:[{name:"Color",position:1,values:["Red"]}],variants:[data.variants[0]],featured_image:red,images:[red]};
    expect(parseShopifyProduct(single,new URL(base+"?color=blue"))).toMatchObject({colors:[],imageUrls:[]});
  });
  it("does not use a featured photo also assigned to a different colour",()=>{
    const conflicting={...data,variants:data.variants.map(v=>({...v,featured_image:{src:blue}})),images:[blue]};
    expect(parseShopifyProduct(conflicting,new URL(base+"?variant=102"))).toMatchObject({colors:["#A9C9E9"],imageUrls:[]});
    const explicitlyWrong={...data,images:[{src:blue,variant_ids:[101]},red]};
    expect(parseShopifyProduct(explicitlyWrong,new URL(base+"?variant=102"))?.imageUrls).toEqual([]);
  });
  const original="https://cdn.shopify.com/s/files/1/0123/4567/8910/files/blue-packshot-front.jpg?v=1796560000";
  const pictureProduct=(images:string[])=>({...sample,options:[{name:"Size",position:1,values:["M"]}],variants:[],featured_image:images[0],images});
  it("recovers the exact original from a numeric resizing URL and keeps the largest published fallback",()=>{
    expect(parseShopifyProduct(pictureProduct([original+"&width=320"]),new URL(base))?.imageUrls).toEqual([original]);
    expect(parseShopifyProduct(pictureProduct([original+"&width=800",original+"&width=1600",original]),new URL(base))?.imageUrls).toEqual([original,original+"&width=1600",original+"&width=800"]);
    expect(parseShopifyProduct(pictureProduct([original+"&height=1800"]),new URL(base))?.imageUrls).toEqual([original,original+"&height=1800"]);
  });
  it("preserves unknown content selectors, but rejects ambiguous sizing instead of trusting a rendition",()=>{
    for(const query of ["&width=1600&view=blue","&width=1600&crop=center","&width=1600&height=1800"]){
      expect(parseShopifyProduct(pictureProduct([original+query]),new URL(base))?.imageUrls).toEqual([original+query]);
    }
    for(const query of ["&width=1600&width=1700","&width=1600&sw=1700","&height=1800&h=1500","&width=12001","&width=800&height=800","&width=1600&blur=8"]){
      expect(parseShopifyProduct(pictureProduct([original+query]),new URL(base))?.imageUrls).toEqual([]);
      expect(isProductPhotoResponse(new URL(original+query),new URL(base),new URL(original))).toBe(false);
    }
    expect(parseShopifyProduct(pictureProduct([original+"&width=1600&width=1700",original+"&width=1200"]),new URL(base))?.imageUrls).toEqual([original,original+"&width=1200"]);
  });
  it("rejects a redirected unrelated file, but allows a rendition of the same versioned asset",()=>{
    const page=new URL(base);
    expect(isProductPhotoResponse(new URL(original+"&width=1600"),page,new URL(original))).toBe(true);
    expect(isProductPhotoResponse(new URL(original.replace("blue-packshot","red-packshot")),page,new URL(original))).toBe(false);
    expect(isProductPhotoResponse(new URL(original.replace("1796560000","1796560001")),page,new URL(original))).toBe(false);
  });
  it("falls back to the largest published rendition when the original exceeds the byte limit",async()=>{
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(pictureProduct([original+"&width=800",original+"&width=1600"])),{headers:{"content-type":"application/json"}}))
      .mockResolvedValueOnce(new Response("too large",{headers:{"content-type":"image/jpeg","content-length":"2000001"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    expect((await fetchRetailerProduct(retailerUrl(base)!,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([base+".js",original,original+"&width=1600"]);
  });
});

describe("reported Bellerose Flake Mountain gallery",()=>{
  const page=new URL("https://bellerose.com/products/men-sweatshirts-flake-mountain");
  // Synthetic image URLs: the public source confirms eight gallery entries,
  // but the exact published image filenames and bytes remain unverified.
  const urls=Array.from({length:8},(_,i)=>"https://bellerose.com/cdn/shop/files/flake-mountain-"+(i+1)+".jpg?v=1790000000");
  const product={
    id:262304,handle:"men-sweatshirts-flake-mountain",title:"Flake crewneck sweatshirt",
    type:"Sweatshirt",vendor:"Bellerose",
    options:[{name:"Size",values:["S","M"]}],
    variants:[{id:1,options:["S"],sku:"BM262304 T1509-715-S"},{id:2,options:["M"],sku:"BM262304 T1509-715-M"}],
    featured_image:urls[0],images:urls,
  };
  it("tries the reported eighth photo first instead of the earlier opaque images",()=>{
    expect(parseShopifyProduct(product,page)?.imageUrls[0]).toBe(urls[7]);
    expect(parseShopifyProduct(product,new URL("https://bellerose.com/en-be/products/men-sweatshirts-flake-mountain"))?.imageUrls[0]).toBe(urls[7]);
  });
  it("prioritises the original of the same selected asset without changing it",()=>{
    expect(parseShopifyProduct({...product,images:[...urls.slice(0,7),urls[7]+"&width=1600"]},page)?.imageUrls.slice(0,2)).toEqual([urls[7],urls[7]+"&width=1600"]);
  });
  it("does not generalise the report to another article, colour, incomplete gallery or changed order",()=>{
    expect(parseShopifyProduct({...product,handle:"men-sweatshirts-flake-calcaire"},new URL("https://bellerose.com/products/men-sweatshirts-flake-calcaire"))?.imageUrls[0]).toBe(urls[0]);
    expect(parseShopifyProduct({...product,images:urls.slice(0,7)},page)?.imageUrls[0]).toBe(urls[0]);
    expect(parseShopifyProduct({...product,images:[...urls.slice(0,7),urls[1]]},page)?.imageUrls[0]).toBe(urls[0]);
    expect(parseShopifyProduct({...product,media:[...urls].reverse().map(src=>({media_type:"image",src}))},page)?.imageUrls[0]).toBe(urls[0]);
    expect(parseShopifyProduct({...product,options:[{name:"Color",values:["Calcaire"],position:1}],variants:[{id:1,options:["Calcaire"]}]},page)?.imageUrls[0]).toBe(urls[0]);
    expect(parseShopifyProduct(product,new URL(page.href+"?variant=999"))?.imageUrls).toEqual([]);
  });
  it("does not override explicit packshot labels, model labels or detail exclusions",()=>{
    const media=urls.map((src,i)=>({media_type:"image",src,alt:i===3?"Product only, front view":i===7?"On model, front view":"Flake crewneck sweatshirt"}));
    expect(parseShopifyProduct({...product,media},page)?.imageUrls[0]).toBe(urls[3]);
    expect(parseShopifyProduct({...product,media:media.map((entry,i)=>({...entry,alt:i===7?"Detail photo":"Flake crewneck sweatshirt"}))},page)?.imageUrls).not.toContain(urls[7]);
  });
  it("applies the same preference to an exact structured HTML gallery",async()=>{
    const {parseProduct}=await import("./product");
    const html='<meta property="og:type" content="product"><meta property="og:title" content="Flake crewneck sweatshirt"><meta property="og:url" content="'+page.href+'"><meta property="og:image" content="'+urls[0]+'"><script type="application/ld+json">'+JSON.stringify({"@type":"Product",url:page.href,name:product.title,brand:"Bellerose",color:"Mountain",image:urls})+'</script>';
    expect(parseProduct(html,page)?.imageUrls[0]).toBe(urls[7]);
  });
  it("keeps the existing fetch budget and imports the preferred full-size response",async()=>{
    const request=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(product),{headers:{"content-type":"application/json"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    expect(await importWithRights(retailerUrl(page.href)!,request,()=>true)).toMatchObject({name:product.title,photoStatus:"imported"});
    expect(request.mock.calls[0][0]).toBe(page.href+".js");
    expect(request.mock.calls[1][0]).toBe(urls[7]);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
