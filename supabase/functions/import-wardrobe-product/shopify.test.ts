import { jpegFixture } from "./image-fixtures";
import { describe, expect, it, vi } from "vitest";
import { retailerUrl, shopifyProductEndpoint, parseShopifyProduct } from "./product";
import { fetchRetailerProduct } from "./fetch-product";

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
