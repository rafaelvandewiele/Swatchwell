import {test} from 'vitest';
import assert from 'node:assert/strict';
import {parseProduct,isProductPhotoResponse,retailerUrl} from './product.ts';
import {observedArticlePhotoRoute,observedArticleRelation,observedArticlePhoto} from './observed-article-photo.ts';
const priorityStoreArticle=(page:URL,retailer:string)=>{const route=observedArticlePhotoRoute(page);return route?.retailer===retailer?route.article:null;};
const priorityStoreRelation=(links:readonly unknown[],sku:unknown,page:URL,retailer:string)=>{const route=observedArticlePhotoRoute(page);return route?.retailer===retailer?observedArticleRelation(links,sku,page,route):"unrelated";};
const priorityStorePhoto=(photo:URL,page:URL,retailer:string)=>{const route=observedArticlePhotoRoute(page);return route?.retailer===retailer?observedArticlePhoto(photo,route):null;};
import {isActiveImportUrl} from '../../../packages/shared/src/retailer-release.ts';
const mango='https://shop.mango.com/be/nl/p/heren/overhemden/linnen/100-linnen-regular-fit-overhemd/27085939/99/00';
const adidas='https://www.adidas.be/nl/samba-og-schoenen/JR8848.html';
const zalando='https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html';
const mangoPhoto='https://media.mango.com/is/image/punto/27085939-99-001?wid=1200';
const adidasPhoto='https://assets.adidas.com/images/w_1200,f_auto,q_auto/0123456789abcdef0123456789abcdef_9366/Samba_OG_JR8848_01_standard.jpg';
const zalandoPhoto='https://img01.ztat.net/article/spp-media-p1/0123456789abcdef0123456789abcdef/abcdef0123456789abcdef0123456789.jpg?imwidth=1200&filter=packshot';
const fixture=(obj:Record<string,unknown>,extra='')=>'<script type="application/ld+json">'+JSON.stringify({'@type':'Product',...obj})+'</script>'+extra;
for(const [retailer,page,sku,name,category,photo,wrong] of [
 ['mango',mango,'27085939-99','Linnen overhemd','Shirts',mangoPhoto,mangoPhoto.replace('-99-','-07-')],
 ['adidas',adidas,'JR8848','Samba OG schoenen','Shoes',adidasPhoto,adidasPhoto.replace('JR8848','LB0965')],
 ['zalando',zalando,'PO254B03R-K11','Polo Ralph Lauren pet','Accessories',zalandoPhoto,zalandoPhoto.replace('abcdef0123456789abcdef0123456789.jpg','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg')],
] as const){
 test(retailer+' exact documented article and selected product photo',()=>{
  const url=new URL(page);
  assert.equal(priorityStoreArticle(url,retailer),sku);
  assert.equal(isActiveImportUrl(page),false,'not yet released');
  const obj={url:page,sku,name,category,color:'Blue',image:{url:photo,altText:'Product only front view'}};
  const result=parseProduct(fixture(obj),url);
  assert.ok(result,retailer+' parser');
  assert.equal(result.category,category);
  assert.deepEqual(result.imageUrls,[photo]);
  assert.equal(isProductPhotoResponse(new URL(photo),url,new URL(photo)),true);
  assert.equal(isProductPhotoResponse(new URL(wrong),url,new URL(photo)),false);
  assert.equal(parseProduct(fixture({...obj,url:undefined,sku:'unproven'}),url),null);
  const wrongPage=retailer==='mango'?page.replace('/99/00','/07/00'):retailer==='adidas'?page.replace('JR8848','LB0965'):page.replace('k11.html','k12.html');
  assert.equal(parseProduct(fixture({...obj,offers:{url:wrongPage}}),url),null);
  const wrongSku=retailer==='mango'?'27085939-07':retailer==='adidas'?'LB0965':'PO254B03R-K12';
  assert.equal(parseProduct(fixture({...obj,sku:wrongSku}),url),null);
  // Unanchored OG assets must not borrow the selected product's identity.
  const mixed=parseProduct(fixture(obj,'<meta property="og:image" content="'+wrong+'">'),url);
  assert.deepEqual(mixed?.imageUrls,[photo]);
  assert.equal(priorityStoreRelation([],sku,url,retailer),'exact');
 });
}
test('Mango and adidas reject different article/colour gallery entries even on valid CDN hosts',()=>{
 for(const [retailer,page,photo,bad] of [
  ['mango',mango,mangoPhoto,mangoPhoto.replace('-99-','-07-')],
  ['adidas',adidas,adidasPhoto,adidasPhoto.replace('JR8848','LB0965')],
 ] as const){
  const u=new URL(page);
  const parsed=parseProduct(fixture({url:page,name:'Shirt or shoes',category:'Shirts',image:[photo,bad]}),u);
  assert.deepEqual(parsed?.imageUrls,[photo]);
  assert.equal(priorityStorePhoto(new URL(bad),u,retailer),null);
  assert.equal(retailerUrl(photo,retailer,true)?.retailer,retailer);
 }
});
test('Zalando Belgian language alias does not collapse another colour or country',()=>{
 const french='https://fr.zalando.be/polo-ralph-lauren-casquette-po254b03r-k11.html';
 assert.equal(retailerUrl(french)?.retailer,'zalando');
 assert.equal(priorityStoreRelation([french],'PO254B03R-K11',new URL(zalando),'zalando'),'exact');
 assert.equal(priorityStoreRelation([french.replace('k11','k12')],'PO254B03R-K11',new URL(zalando),'zalando'),'unrelated');
 assert.equal(priorityStoreRelation([french.replace('fr.zalando.be','zalando.fr')],'PO254B03R-K11',new URL(zalando),'zalando'),'unrelated');
 assert.equal(isActiveImportUrl(french),false);
});
test('only same published full-size rendition, never an arbitrary redirect or duplicate width',()=>{
 for(const [retailer,page,photo,smaller,tiny] of [
  ['mango',mango,mangoPhoto,mangoPhoto.replace('1200','800'),mangoPhoto.replace('1200','300')],
  ['adidas',adidas,adidasPhoto,adidasPhoto.replace('1200','800'),adidasPhoto.replace('1200','300')],
  ['zalando',zalando,zalandoPhoto,zalandoPhoto.replace('1200','800'),zalandoPhoto.replace('1200','300')],
 ] as const){
  const u=new URL(page);
  assert.equal(isProductPhotoResponse(new URL(smaller),u,new URL(photo)),true);
  assert.equal(isProductPhotoResponse(new URL(tiny),u,new URL(photo)),false);
  assert.equal(isProductPhotoResponse(new URL(photo.replace('https://','https://evil.example/')),u,new URL(photo)),false);
 }
 assert.equal(priorityStorePhoto(new URL(mangoPhoto+'&wid=1000'),new URL(mango),'mango'),null);
 assert.equal(priorityStorePhoto(new URL(zalandoPhoto+'&imwidth=1000'),new URL(zalando),'zalando'),null);
});
