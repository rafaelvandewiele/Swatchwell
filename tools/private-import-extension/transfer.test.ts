import {describe,it,expect} from "vitest";
import {parseOpenedProduct,checkedPhoto,makeTransfer} from "./transfer";
import {jpegFixture} from "../../supabase/functions/import-wardrobe-product/image-fixtures.ts";
import {parsePrivateProductFile} from "../../packages/shared/src/index.ts";
const page="https://www.charlestyrwhitt.com/eu/en_IE/blue-shirt/SHIRT123.html";
const model="https://www.charlestyrwhitt.com/media/model-front.jpg";
const front="https://www.charlestyrwhitt.com/media/packshot-front.jpg";
const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue Oxford Shirt",url:page,brand:"Example",image:[{url:model,caption:"On model front view"},{url:front,caption:"Product only, front view"}]})+'</script>';
const encoded=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes));
describe("user-opened product transfer",()=>{
  it("uses the current exact product and ranks only published, associated images",()=>{
    const result=parseOpenedProduct({url:page,html,observed:[model,front,"https://www.charlestyrwhitt.com/unrelated.jpg"]},page);
    expect(result?.product.name).toBe("Blue Oxford Shirt");
    expect(result?.photos).toEqual([front,model]);
    expect(parseOpenedProduct({url:page,html,observed:[model]},page)?.photos).toEqual([model]);
    expect(parseOpenedProduct({url:page,html,observed:[front]},page+"?color=red")).toBeNull();
  });
  it("does not accept an unrelated product or unsupported host",()=>{
    expect(parseOpenedProduct({url:page,html:html.replace(page,"https://www.charlestyrwhitt.com/other.html"),observed:[front]},page)).toBeNull();
    expect(parseOpenedProduct({url:"https://example.invalid",html,observed:[front]},"https://example.invalid")).toBeNull();
  });
  it("keeps original full-size encoded bytes and rejects thumbnails or fake MIME",()=>{
    const base64=encoded(jpegFixture(1200,1800));
    expect(checkedPhoto({contentType:"image/jpeg",base64})).toMatchObject({width:1200,height:1800,image:{contentType:"image/jpeg",base64}});
    expect(checkedPhoto({contentType:"image/jpeg",base64:encoded(jpegFixture(265,265))})).toBeNull();
    expect(checkedPhoto({contentType:"image/png",base64})).toBeNull();
    const product=parseOpenedProduct({url:page,html,observed:[front]},page)!.product;
    const transfer=makeTransfer({...product,image:{contentType:"image/jpeg",base64}});
    expect(transfer&&parsePrivateProductFile(transfer)?.image?.base64).toBe(base64);
    expect(makeTransfer({...product,image:{contentType:"image/jpeg",base64:"AAAA"}})).toBeNull();
  });
});

it("Zalando preview keeps ordinary sizes and refuses unknown product selectors or conflicting canonical colour",()=>{
  const source="https://www.zalando.be/fixture-shirt-qs122d0j2-k11.html";
  const picture="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1600";
  const og='<meta property="og:url" content="'+source+'"><link rel="canonical" href="'+source+'"><meta property="og:type" content="product"><meta property="og:title" content="Blue Oxford Shirt"><meta property="og:image" content="'+picture+'">';
  const withSize=source+"?size=45.5";
  expect(parseOpenedProduct({url:withSize,html:og,observed:[picture]},withSize)?.product.sourceUrl).toBe(source);
  const unknown=source+"?unreviewedSelector=example";
  expect(parseOpenedProduct({url:unknown,html:og,observed:[picture]},unknown)).toBeNull();
  const conflict=og+'<link rel="canonical" href="'+source.replace("k11.html","k12.html")+'">';
  expect(parseOpenedProduct({url:source,html:conflict,observed:[picture]},source)).toBeNull();
});
