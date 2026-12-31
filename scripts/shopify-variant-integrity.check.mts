import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseShopifyProduct,shopifyProductEndpoint} from '../supabase/functions/import-wardrobe-product/product.ts';
import {createActiveImportHandler} from '../supabase/functions/import-wardrobe-product/handler.ts';
import {jpegFixture} from '../supabase/functions/import-wardrobe-product/image-fixtures.ts';
import {isActiveImportUrl} from "../packages/shared/src/retailer-release.ts";
import {matchesImportedProductRequest} from "../packages/shared/src/product-source.ts";

// Documented storefront routes; variant IDs, metadata and images are fixtures.
const rows=[
 ['ami','https://www.amiparis.com/en-be/products/blue-cotton-shirt-with-ami-de-coeur-hsh958co03074844'],
 ['arte','https://arte-antwerp.com/products/pink-serial-t-shirt-white'],
 ['bellerose','https://bellerose.com/products/men-shirts-gollip-blue-fog'],
 ['colorfulstandard','https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male'],
 ['danjohn','https://danjohn.com/it-it/products/camicia-misto-lino-coreana-a-righe-celeste'],
 ['noexcess','https://no-excess.com/products/sedoc-travel-shirt-dark-brown'],
] as const;
const root='https://cdn.shopify.com/s/files/1/0123/4567/8910/files/';
const red=root+'red-packshot-front.jpg?v=1796560000';
const blue=root+'blue-model-front.jpg?v=1796560000';
const unknown=root+'opaque-packshot-front.jpg?v=1796560000';
const linked=root+'linked-packshot-front.jpg?v=1796560000';
const conflict=root+'conflict-packshot-front.jpg?v=1796560000';
const generic=root+'unassigned-packshot-front.jpg?v=1796560000';
const project='https://fixture.supabase.co',auth=project+'/auth/v1/user',quota=project+'/rest/v1/rpc/reserve_wardrobe_import';
const config={projectUrl:project,anonKey:'fixture-anon',serviceKey:'fixture-service'};
const user={id:'11111111-2222-4333-8444-555555555555',email_confirmed_at:'2026-01-01T00:00:00Z'};
const data=(page:URL)=>({id:123456789,handle:page.pathname.split('/').at(-1),title:'Red Oxford Shirt',type:'Shirt',vendor:'Fixture Brand',
 options:[{name:'Size',position:1,values:['S','M']}],
 variants:[{id:101,sku:'RED-S',options:['S'],featured_image:{src:red}},{id:102,sku:'BLUE-M',options:['M'],featured_image:{src:blue}}],
 featured_image:red,images:[red,blue,unknown]});
for(const [id,source] of rows){
 const page=new URL(source+'?variant=102');
 test(id+': explicit selected variant cannot borrow a generic gallery or parent colour',()=>{
  const product=data(page);
  assert.equal(isActiveImportUrl(source),true);
  const parsed=parseShopifyProduct(product,page);
  assert.ok(parsed);assert.deepEqual(parsed.colors,[]);assert.deepEqual(parsed.imageUrls,[blue]);
  const sku=parseShopifyProduct(product,new URL(source+'?sku=BLUE-M'));
  assert.deepEqual(sku?.colors,[]);assert.deepEqual(sku?.imageUrls,[blue]);
  assert.deepEqual(parseShopifyProduct({...product,variants:product.variants.map(v=>({...v,featured_image:null}))},page)?.imageUrls,[]);
 });
 test(id+': exact selected-variant associations work without a colour field; contradictions do not',()=>{
  const product=data(page);
  const assigned={...product,images:[red,unknown,{src:linked,variant_ids:[102]},{src:conflict,variant_ids:[102]}],media:[{media_type:'image',src:conflict,variant_ids:[101]}]};
  assert.deepEqual(parseShopifyProduct(assigned,page)?.imageUrls,[linked,blue]);
  const duplicate={...product,variants:[...product.variants,{...product.variants[0],id:102}]};
  for(const q of ['?sku=BLUE-M','?variant=102']){
   const result=parseShopifyProduct(duplicate,new URL(source+q));assert.deepEqual(result?.colors,[]);assert.deepEqual(result?.imageUrls,[]);
  }
 });
 test(id+': through the active handler, a missing exact photo never causes a default-gallery request',async()=>{
  const endpoint=shopifyProductEndpoint(page,id)?.href;assert.ok(endpoint);
  for(const available of [true,false]){
   const calls:string[]=[];
   const handler=createActiveImportHandler(config,async(input,init)=>{
    const value=String(input);calls.push(value);
    if(value===auth)return Response.json(user);
    if(value===quota)return Response.json(true);
    assert.equal(new Headers(init?.headers).has('Authorization'),false);
    if(value===endpoint)return Response.json(data(page));
    if(value===blue)return available?new Response(jpegFixture(1200,1800),{headers:{'content-type':'image/jpeg'}}):new Response(null,{status:404});
    throw Error('Unexpected request '+value);
   });
   const response=await handler(new Request('https://fixture.example/import',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({url:page.href,purpose:'private-wardrobe-v1',privateUse:true,includePhoto:true})}));
   const result=await response.json();assert.equal(response.status,200);assert.equal(matchesImportedProductRequest(page.href,result),true);
   assert.deepEqual(result.colors,[]);assert.equal(result.photoStatus,available?'imported':'unavailable');
   if(!available)assert.equal(result.image,null);
   assert.deepEqual(calls,[auth,quota,endpoint,blue]);
  }
 });
}

test('proven single-colour galleries keep unassigned valid images but reject explicitly invalid associations',()=>{
 const page=new URL(rows[3][1]+'?variant=102');
 const p=data(page);
 const product={...p,title:'Polar Blue Oxford Shirt',options:[{name:'Color',position:1,values:['Polar Blue']}],variants:p.variants.map(v=>({...v,options:['Polar Blue'],featured_image:{src:v.id===102?blue:unknown}})),featured_image:generic,images:[generic,blue,{src:linked,variant_ids:[101,102]},{src:conflict,variant_ids:[999]}]};
 const result=parseShopifyProduct(product,page);
 assert.deepEqual(result?.colors,['#A9C9E9']);assert.ok(result?.imageUrls.includes(generic));assert.ok(!result?.imageUrls.includes(unknown));assert.ok(!result?.imageUrls.includes(linked));assert.ok(result?.imageUrls.includes(blue));assert.ok(!result?.imageUrls.includes(conflict));
});
test('a single exact variant may retain its own parent gallery; a malformed ID is not a valid selection',()=>{
 const page=new URL(rows[3][1]+'?variant=102'),p=data(page);
 const single={...p,title:'Blue Oxford Shirt',variants:[p.variants[1]],featured_image:blue,images:[blue,unknown]};
 assert.ok(parseShopifyProduct(single,page)?.imageUrls.includes(unknown));
 const bad={...single,variants:[{...single.variants[0],id:0}]};
 const result=parseShopifyProduct(bad,new URL(rows[3][1]+'?sku=BLUE-M'));
 assert.deepEqual(result?.colors,[]);assert.deepEqual(result?.imageUrls,[]);
});

test('both association spellings and featured-image bindings must agree; malformed mapping never proves a view',()=>{
 const page=new URL(rows[3][1]+'?variant=102'),p=data(page);
 for(const mapping of [{variant_ids:[102],variantIds:[101]},{variant_ids:'102'},{variant_ids:[0]},{variant_ids:[102,null]}]){
  const product={...p,images:[{src:linked,...mapping},blue]};
  assert.deepEqual(parseShopifyProduct(product,page)?.imageUrls,[blue]);
 }
 const product={...p,variants:[p.variants[0],{...p.variants[1],featured_image:{src:blue,variant_ids:[101]}}]};
 assert.deepEqual(parseShopifyProduct(product,page)?.imageUrls,[]);
});
test('a selected variant cannot be proved from a truncated or malformed variant list',()=>{
 const page=new URL(rows[3][1]+'?variant=102'),p=data(page);
 for(const variants of [[...p.variants,null],[p.variants[0],{...p.variants[1],id:Number.MAX_SAFE_INTEGER+1}]]){
  const result=parseShopifyProduct({...p,variants},page);assert.deepEqual(result?.colors,[]);assert.deepEqual(result?.imageUrls,[]);
 }
 const capped=[...p.variants,...Array.from({length:249},(_,i)=>({id:200+i,sku:'OTHER-'+i,options:['S']}))];
 const exact=parseShopifyProduct({...p,variants:capped},page);
 assert.deepEqual(exact?.colors,[]);assert.deepEqual(exact?.imageUrls,[blue]);
 const beyondPage=parseShopifyProduct({...p,variants:capped},new URL(rows[3][1]+'?variant=448'));
 assert.deepEqual(beyondPage?.colors,[]);assert.deepEqual(beyondPage?.imageUrls,[]);
});
