import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseProduct,retailerUrl} from '../supabase/functions/import-wardrobe-product/product.ts';
import {fetchRetailerProduct} from '../supabase/functions/import-wardrobe-product/fetch-product.ts';
import {createActiveImportHandler,userDirectedRetailerAccess} from '../supabase/functions/import-wardrobe-product/handler.ts';
import {jpegFixture} from '../supabase/functions/import-wardrobe-product/image-fixtures.ts';
import {observedArticlePhotoRoute,observedArticleRelation,observedArticlePhoto,eligibleArticlePhoto} from '../supabase/functions/import-wardrobe-product/observed-article-photo.ts';
import {extraPublishedAsset,extraPublishedLabel} from '../supabase/functions/import-wardrobe-product/extra-article-photo.ts';
import {isFullSizeProductPhoto} from '../supabase/functions/import-wardrobe-product/image-quality.ts';
import {isActiveImportUrl} from '../packages/shared/src/retailer-release.ts';
// Historical page/media shapes; larger renditions and all mutations are
// synthetic URL fixtures, not a live retrieval or permission claim.
const rows=[
 {id:'lee',page:'https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-rinse-112118455.html',sku:'112118455',wrong:'112118456',photo:'https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop'},
 {id:'wrangler',page:'https://eu.wrangler.com/be-nl/shop/jeans/heren-jeans-per-stijl/texas-regular-straight/texas-straight-high-stretch-jean-in-texas-sky-112386860.html',sku:'112386860',wrong:'112370854',photo:'https://imageseu.wrangler.com/is/image/EUWrangler/112386860_1?%24PDP24-XXLARGE%24=&fit=crop'},
 {id:'primark',page:'https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-zwart-991183046804',sku:'991183046804',wrong:'991183046002',photo:'https://cdn.media.amplience.net/i/primark/991183046804_05'},
 {id:'lacoste',page:'https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00-59X.html',sku:'L1212_59X',wrong:'L1212_DPD',photo:'https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=1200'},
 {id:'thenorthface',page:'https://www.thenorthface.com/nl-be/p/heren-211701/1996-retro-nuptse-jas-voor-heren-NF0A3C8D?color=RH1',sku:'NF0A3C8DRH1',wrong:'NF0A3C8D2EK',photo:'https://assets.thenorthface.eu/images/t_img/c_fill,f_auto,h_2500,e_sharpen:60,w_2000/v1751996223/NF0A3C8DRH1-HERO/Nuptse-Jacket-HERO.jpg'},
 {id:'columbia',page:'https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013',sku:'2071215_013',wrong:'2071215_349',photo:'https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=1612&w=1536'},
 {id:'dickies',page:'https://dickies.eu/en-be/products/hickory-long-sleeve-work-shirt-dk0a889sri21-blue',sku:'DK0A889SRI2',wrong:'DK0A88N9BLK',photo:'https://dickies.eu/cdn/shop/files/DK0A889SRI2-1.jpg?v=1780916525&width=800'},
 {id:'sarenza',page:'https://www.sarenza.com/be/nl/lage-sneakers-mr530-wit/PCID_596890.html',sku:'596890',wrong:'596891',photo:'https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg'},
 {id:'brooksbrothers',page:'https://www.brooksbrothers.eu/en-nl/men/clothing/casual-shirts/regular-fit-oxford-non-iron-button-down-shirt-light-blue-1000095299US100199963.html',sku:'1000095299US100199963',wrong:'1000095299US100199964',photo:'https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg?sh=1548&sm=fit&sw=1125'},
 {id:'clarks',page:'https://www.clarks.com/en-be/desert-boot/26188312-p',sku:'26188312',wrong:'26188309',photo:'https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088'},
] as const;
for(const row of rows)test(row.id+' actual composed article and media policies',()=>{
 const page=new URL(row.page),photo=new URL(row.photo),route=observedArticlePhotoRoute(page);
 assert.equal(route?.retailer,row.id);assert.equal(route?.article,row.sku);assert.ok(route);
 assert.equal(isActiveImportUrl(row.page),false);
 assert.equal(observedArticleRelation([row.page],row.sku,page,route),'exact');
 assert.equal(observedArticleRelation([row.page],row.wrong,page,route),'unrelated');
 assert.equal(observedArticleRelation([],row.sku,page,route),'unrelated');
 assert.equal(observedArticleRelation([row.page,'https://example.org/product'],row.sku,page,route),'unrelated');
 const asset=observedArticlePhoto(photo,route);assert.ok(asset);assert.equal(eligibleArticlePhoto(asset),true);
 const wrongPhoto=row.id==='brooksbrothers'?row.photo.replace('100199963','100199964'):row.photo.replace(row.sku,row.wrong);
 assert.equal(observedArticlePhoto(new URL(wrongPhoto),route),null);
 for(const other of rows.filter(other=>other.id!==row.id))assert.equal(observedArticlePhoto(new URL(other.photo),route),null,other.id);
 const bad=new URL(row.page);bad.searchParams.set('token','secret');
 assert.equal(observedArticlePhotoRoute(bad)?.article,null);
 assert.equal(observedArticlePhoto(new URL(row.photo+(row.photo.includes('?')?'&':'?')+'token=secret'),route),null);
});
test('Selected parent codes cannot prove a colour without the exact article URL',()=>{
 for(const [index,parent] of [[3,'L1212-00'],[4,'NF0A3C8D'],[5,'2071215']] as const){
  const row=rows[index],page=new URL(row.page),route=observedArticlePhotoRoute(page)!;
  assert.equal(observedArticleRelation([],parent,page,route),'unrelated');
  assert.equal(observedArticleRelation([row.page],parent,page,route),'exact');
 }
});
test('URL thumbnail hints fail; actual raster dimensions remain mandatory',()=>{
 for(const [index,from,to] of [[3,'imwidth=1200','imwidth=320'],[5,'h=1612&w=1536','h=806&w=768'],[6,'width=800','width=160'],[8,'sh=1548&sm=fit&sw=1125','sh=516&sm=fit&sw=375'],[9,'w=2088','w=500']] as const){
  const row=rows[index],route=observedArticlePhotoRoute(new URL(row.page))!;
  const small=observedArticlePhoto(new URL(row.photo.replace(from,to)),route);assert.ok(small,row.id);assert.equal(eligibleArticlePhoto(small),false,row.id);
 }
 assert.equal(isFullSizeProductPhoto({contentType:'image/jpeg',width:600,height:999}),false);
 assert.equal(isFullSizeProductPhoto({contentType:'image/jpeg',width:600,height:1000}),true);
});
test('Observed photo keys distinguish transformations, colour, view and market',()=>{
 const pairs=[[3,'nl_BE','fr_BE'],[4,'v1751996223','v1751996224'],[5,'h=1612','h=1500'],[6,'1780916525','1780916526'],[7,'_09.jpg','_10.jpg'],[8,'dw29e6fc7a','dw29e6fc7b'],[9,'GW_4','GW_1']] as const;
 for(const [index,from,to] of pairs){
  const row=rows[index],route=observedArticlePhotoRoute(new URL(row.page))!,first=observedArticlePhoto(new URL(row.photo),route),other=observedArticlePhoto(new URL(row.photo.replace(from,to)),route);
  assert.ok(first);assert.notEqual(first.key,other?.key,row.id);
 }
});
test('Historic standalone labels are confined to individually reviewed assets',()=>{
 for(const index of [2,7,8,9]){
  const row=rows[index],asset=extraPublishedAsset(new URL(row.photo));assert.ok(asset);
  assert.match(extraPublishedLabel(asset,new URL(row.page)),/product only front view/);
  assert.equal(extraPublishedLabel(asset,new URL(rows[0].page)),'');
 }
});

// Run the actual parser and bounded transport together for each individually
// documented route. All HTTP responses and image bytes are local fixtures.
const html=(data:unknown)=>new Response('<script type="application/ld+json">'+JSON.stringify(data)+'</script>',{headers:{'content-type':'text/html'}});
const fixtureConfig={projectUrl:'https://fixture.invalid',anonKey:'fixture-anon',serviceKey:'fixture-service'};
const authResponse=()=>Response.json({id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',email_confirmed_at:'2026-01-01T00:00:00Z'});
const request=(url:string)=>new Request('https://fixture.invalid/import',{method:'POST',headers:{Authorization:'Bearer fixture-user','Content-Type':'application/json'},body:JSON.stringify({url,purpose:'private-wardrobe-v1',privateUse:true,includePhoto:true})});
const chainRows=[
 ...rows.map(row=>({
  ...row,
  title:row.id==='lee'||row.id==='wrangler'?'Straight blue jeans':row.id==='lacoste'?'Blue polo shirt':row.id==='thenorthface'||row.id==='columbia'?'Blue outdoor jacket':row.id==='sarenza'?'Blue sneakers':row.id==='clarks'?'Blue desert boots':'Blue Oxford shirt',
  category:row.id==='lee'||row.id==='wrangler'?'Trousers':row.id==='lacoste'?'Polo shirts':row.id==='thenorthface'||row.id==='columbia'?'Outerwear':row.id==='sarenza'||row.id==='clarks'?'Shoes':'Shirts',
  wrongPhoto:row.id==='brooksbrothers'?row.photo.replace('100199963','100199964'):row.photo.replace(row.sku,row.wrong),opaque:false,
 })),
 // Additional previously documented routes from the priority/extra/footwear
 // Vitest suites. For opaque galleries only the exact anchored asset is
 // supplied; URL shape alone cannot prove which opaque asset is correct.
 {id:'mango',page:'https://shop.mango.com/be/nl/p/heren/overhemden/linnen/100-linnen-regular-fit-overhemd/27085939/99/00',sku:'27085939-99',title:'Linen shirt',category:'Shirts',photo:'https://media.mango.com/is/image/punto/27085939-99-001?wid=1200',wrongPhoto:'https://media.mango.com/is/image/punto/27085939-07-001?wid=1200',opaque:false},
 {id:'adidas',page:'https://www.adidas.be/nl/samba-og-schoenen/JR8848.html',sku:'JR8848',title:'Samba OG shoes',category:'Shoes',photo:'https://assets.adidas.com/images/w_1200,f_auto,q_auto/0123456789abcdef0123456789abcdef_9366/Samba_OG_JR8848_01_standard.jpg',wrongPhoto:'https://assets.adidas.com/images/w_1200,f_auto,q_auto/0123456789abcdef0123456789abcdef_9366/Samba_OG_LB0965_01_standard.jpg',opaque:false},
 {id:'zalando',page:'https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html',sku:'PO254B03R-K11',title:'Polo Ralph Lauren cap',category:'Accessories',photo:'https://img01.ztat.net/article/spp-media-p1/0123456789abcdef0123456789abcdef/abcdef0123456789abcdef0123456789.jpg?imwidth=1200&filter=packshot',wrongPhoto:'https://img01.ztat.net/article/spp-media-p1/0123456789abcdef0123456789abcdef/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1200&filter=packshot',opaque:true},
 {id:'newbalance',page:'https://www.newbalance.be/fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR',sku:'U574BGR',title:'574 sneakers',category:'Shoes',photo:'https://nb.scene7.com/is/image/NB/u574bgr_nb_02_i?$pdpflexf2$&hei=1800&wid=1800',wrongPhoto:'https://nb.scene7.com/is/image/NB/u574bgb_nb_02_i?$pdpflexf2$&hei=1800&wid=1800',opaque:false},
 {id:'next',page:'https://www.nextdirect.com/be/en/style/su620384/f30002',sku:'F30-002',title:'Regular Fit Oxford Shirt',category:'Shirts',photo:'https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize,width=1200',wrongPhoto:'https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30003s7.jpg?im=Resize,width=1200',opaque:false},
 {id:'levis',page:'https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010165',sku:'00501-0165',title:'501 Original Jeans',category:'Trousers',photo:'https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=1200&hei=1600',wrongPhoto:'https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0166_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=1200&hei=1600',opaque:false},
 {id:'diesel',page:'https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL01.html',sku:'A03558_0ADBL_01',title:'2019 D-Strukt Slim Jeans',category:'Trousers',photo:'https://be.diesel.com/dw/image/v2/BBLG_PRD/on/demandware.static/-/Sites-diesel-master-catalog/default/dw1234abcd/images/large/A03558_0ADBL_01_F.jpg?q=80',wrongPhoto:'https://be.diesel.com/dw/image/v2/BBLG_PRD/on/demandware.static/-/Sites-diesel-master-catalog/default/dw1234abcd/images/large/A03558_0ADBL_02_F.jpg?q=80',opaque:false},
 {id:'vans',page:'https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY28',sku:'VN000D3HY28',title:'Old Skool Shoes',category:'Shoes',photo:'https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_2500,w_2000/v1712345678/VN000D3HY28-HERO/Old-Skool-HERO.jpg',wrongPhoto:'https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_2500,w_2000/v1712345678/VN000D3HY29-HERO/Old-Skool-HERO.jpg',opaque:false},
 {id:'timberland',page:'https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061713',sku:'TB110061713',title:'Premium 6 Inch Boots',category:'Shoes',photo:'https://assets.timberland.eu/images/t_img/f_auto,h_1300,e_sharpen:60,w_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Boot-ALT4.png',wrongPhoto:'https://assets.timberland.eu/images/t_img/f_auto,h_1300,e_sharpen:60,w_1300/dpr_2.0/v1712583859/TB110061714-ALT4/Boot-ALT4.png',opaque:false},
 {id:'footlocker',page:'https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html',sku:'314206535404',title:'Nike Air Max Tuned 1 shoes',category:'Shoes',photo:'https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&wid=1600&hei=1600',wrongPhoto:'https://assets.footlocker.com/is/image/FLDM/314206535405_01?bfc=on&fmt=webp-alpha&wid=1600&hei=1600',opaque:false},
 {id:'only',page:'https://www.only.com/nl-be/product/15401078_127_1378573/regular-fit-overhemd-kraag-verlaagde-schoudernaden-overhemd',sku:'15401078',title:'ONLLAXY Overhemd',category:'Shirts',photo:'https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700',wrongPhoto:'https://images.only.com/15401078/5310019/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700',opaque:true},
 {id:'converse',page:'https://www.converse.com/fr/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html',sku:'M7652C_120',title:'Chuck Taylor sneakers',category:'Shoes',photo:'https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg?strip=false&sw=964',wrongPhoto:'https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw0e0d9210/images/a_107/M7653C_A_107X1.jpg?strip=false&sw=964',opaque:false},
];
for(const row of chainRows){
 const page=new URL(row.page),target=retailerUrl(row.page)!;
 const {title,category,wrongPhoto}=row;
 const product={ '@type':'Product',url:row.page,sku:row.sku,name:title,category,brand:{name:'Fixture manufacturer'},color:'Blue',image:row.opaque?[row.photo]:[wrongPhoto,row.photo] };
 test(row.id+' full parser and transport retain only the matching published image',async()=>{
  const parsed=parseProduct('<script type="application/ld+json">'+JSON.stringify(product)+'</script>',page);
  assert.ok(parsed);assert.equal(parsed.category,category);assert.deepEqual(parsed.imageUrls,[row.photo]);
  const calls:string[]=[];
  const result=await fetchRetailerProduct(target,async(input,init)=>{
   const url=String(input);calls.push(url);
   assert.equal(init?.credentials,'omit');assert.equal(new Headers(init?.headers).get('authorization'),null);
   if(url===row.page)return html(product);
   if(url===row.photo)return new Response(jpegFixture(1200,1800),{headers:{'content-type':'image/jpeg'}});
   throw Error('Unexpected fixture request '+url);
  },userDirectedRetailerAccess);
  assert.equal(result.photoStatus,'imported');assert.equal(result.brand,'Fixture manufacturer');assert.equal(result.category,category);assert.deepEqual(result.photoDimensions,{width:1200,height:1800});
  assert.deepEqual(calls,[row.page,row.photo]);
 });
 test(row.id+' full transport rejects unrelated image redirects and undersized bytes',async()=>{
  for(const mode of ['redirect','small'] as const){
   const calls:string[]=[];
   const result=await fetchRetailerProduct(target,async(input)=>{
    const url=String(input);calls.push(url);
    if(url===row.page)return html(product);
    if(url===row.photo)return mode==='redirect'?new Response(null,{status:302,headers:{location:wrongPhoto}}):new Response(jpegFixture(200,300),{headers:{'content-type':'image/jpeg'}});
    throw Error('Unexpected fixture request '+url);
   },userDirectedRetailerAccess);
   assert.equal(result.image,null);assert.equal(result.photoStatus,'quality_rejected');assert.deepEqual(calls,[row.page,row.photo]);
  }
 });
 test(row.id+' remains blocked by the production release gate before quota or retailer access',async()=>{
  const calls:string[]=[];
  const handler=createActiveImportHandler(fixtureConfig,async(input)=>{
   const url=String(input);calls.push(url);
   if(url===fixtureConfig.projectUrl+'/auth/v1/user')return authResponse();
   throw Error('Unexpected fixture request '+url);
  });
  const result=await handler(request(row.page));
  assert.equal(result.status,400);assert.deepEqual(await result.json(),{error:'unsupported_retailer'});assert.deepEqual(calls,[fixtureConfig.projectUrl+'/auth/v1/user']);
 });
}
