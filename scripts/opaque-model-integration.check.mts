import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observedModelLinkHint} from '../packages/shared/src/product-model-hints.ts';
import {normalizeProductSourceUrl as clientSource,normalizePrivateImportRequestUrl as clientRequest,sameProductSourceUrl,matchesImportedProductRequest} from '../packages/shared/src/product-source.ts';
import {productSourceUrl as edgeSource,normalizePrivateImportRequestUrl as edgeRequest,productLinkRelation} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
import {isActiveImportUrl} from '../packages/shared/src/retailer-release.ts';
const jeans='https://www.g-star.com/nl_be/shop/heren/jeans/';
const fred='https://www.fredperry.com/';
const birk='https://www.birkenstock.com/be-nl/';
const rows=[
 [jeans+'d06761-8968-8436','D-Staq 5-Pocket Slim Jeans','Trousers','G-STAR'],
 [jeans+'d06761-7209-89','D-Staq 5-Pocket Slim Jeans','Trousers','G-STAR'],
 [jeans+'d05385-b964-a810','D-Staq Slim Jeans','Trousers','G-STAR'],
 [jeans+'d05385-8968-071','D-Staq Slim Jeans','Trousers','G-STAR'],
 [jeans+'d22565-d112-b990','D-Staq Slim Jeans','Trousers','G-STAR'],
 [jeans+'d28239-d858-b843','Mosa Straight Jeans','Trousers','G-STAR'],
 [fred+'men/m3600-m3600-60d.html','M3600 Fred Perry shirt','Polo shirts','Fred Perry'],
 [fred+'eu-de/herren/m3600-m3600-67c.html','M3600 Fred Perry shirt','Polo shirts','Fred Perry'],
 [fred+'eu-de/m3600-m3600-200.html','M3600 Fred Perry shirt','Polo shirts','Fred Perry'],
 [fred+'eu/men/the-fred-perry-shirt/m3600-m3600-73c.html','M3600 Fred Perry shirt','Polo shirts','Fred Perry'],
 [birk+'arizona-birko-flor/arizona-core-birkoflor-0-eva-u_1.html','Arizona Birko-Flor','Shoes','Birkenstock'],
 [birk+'arizona-birko-flor/arizona-iconsreinterpreted-birkoflor-0-eva-u_10.html','Arizona Birko-Flor','Shoes','Birkenstock'],
 [birk+'arizona-birko-flor/arizona-birkoflor-birkoflor-0-eva-u_395.html','Arizona Birko-Flor','Shoes','Birkenstock'],
 [birk+'arizona-birko-flor-nubuck/arizona-birkibuc-birkoflornubuck-S006159-eva-m_11984.html','Arizona Birko-Flor Nubuck','Shoes','Birkenstock'],
 [birk+'arizona-natural-leather/arizonabs-newdressyhex-naturalleather-S005189-eva-w_12264.html','Arizona Natural Leather','Shoes','Birkenstock'],
 [birk+'arizona-eva/arizona-eva-eva-0-eva-u_3716.html','Arizona EVA','Shoes','Birkenstock'],
] as const;
for(const [url,name,category,brand] of rows)test('exact local model hint and source identity: '+url,()=>{
 const hint=observedModelLinkHint(new URL(url));
 assert.deepEqual(hint,{name,category,brand});
 assert.equal(isActiveImportUrl(url),false);
 const tracked=url+'?utm_source=fixture&fbclid=fixture';
 assert.equal(clientSource(tracked),url);assert.equal(edgeSource(tracked),url);
 assert.equal(clientRequest(tracked),url);assert.equal(edgeRequest(tracked),url);
 assert.equal(matchesImportedProductRequest(tracked,{sourceUrl:url}),true);
 assert.equal(productLinkRelation([tracked],new URL(url)),'exact');
 const spoof=new URL(url);spoof.hostname+='.example.org';
 assert.equal(observedModelLinkHint(spoof),null);
});
test('Fred Perry breadcrumb aliases preserve the complete colour SKU and market',()=>{
 const page=rows[7][0],alias=fred+'eu-de/herren/latest-releases/m3600-m3600-67c.html';
 assert.equal(sameProductSourceUrl(page,alias),true);
 assert.equal(productLinkRelation([alias],new URL(page)),'exact');
 assert.equal(productLinkRelation([page],new URL(alias)),'exact');
 assert.equal(matchesImportedProductRequest(page,{sourceUrl:alias}),true);
 for(const other of [rows[8][0],alias.replace('67c','75c'),fred+'men/latest-releases/m3600-m3600-67c.html',alias.replace('m3600-m3600','m3600-m3601')]){
  assert.equal(sameProductSourceUrl(page,other),false,other);
  assert.notEqual(productLinkRelation([other],new URL(page)),'exact',other);
 }
});
test('G-STAR full fabric/colour and Birkenstock full selected paths never collapse',()=>{
 for(const [a,b] of [[rows[0][0],rows[1][0]],[rows[2][0],rows[3][0]],[rows[0][0],rows[0][0].replace('8436','6028')],[rows[10][0],rows[11][0]],[rows[12][0],rows[12][0].replace('_395','_1401')],[rows[10][0],rows[10][0].replace('be-nl','be-fr')]]){
  assert.equal(sameProductSourceUrl(a,b),false,b);assert.notEqual(productLinkRelation([b],new URL(a)),'exact',b);assert.equal(matchesImportedProductRequest(a,{sourceUrl:b}),false,b);
 }
});
test('Unreviewed selectors cannot silently override the exact product on either platform',()=>{
 for(const i of [0,7,10]){
  const url=rows[i][0];
  for(const suffix of ['?color=blue','?variant=42','?color=blue&color=red','?token=secret','?width=2','?variant=42#details']){
   const bad=url+suffix;
   assert.equal(observedModelLinkHint(new URL(bad)),null,bad);
   assert.equal(clientSource(bad),null,bad);assert.equal(edgeSource(bad),null,bad);
   assert.equal(clientRequest(bad),null,bad);assert.equal(edgeRequest(bad),null,bad);
   assert.equal(productLinkRelation([bad],new URL(url)),'unrelated',bad);
   assert.equal(productLinkRelation([url],new URL(bad)),'unrelated',bad);
  }
 }
});
test('No invented model from category, unrelated material, or malformed article',()=>{
 for(const url of [jeans,jeans+'d06761-8968',fred+'eu-de/herren/m3600-m3601-67c.html',fred+'eu-de/account/m3600-m3600-67c.html',fred+'eu-de/herren/m3601-m3601-67c.html',birk+'arizona-birko-flor/',rows[10][0].replace('arizona-core','boston-core'),rows[10][0].replace('arizona-core','gift-card'),rows[13][0].replace('S006159','S0061599')])assert.equal(observedModelLinkHint(new URL(url)),null,url);
 assert.deepEqual(observedModelLinkHint(new URL(jeans+'d99999-1234-01')),{name:'G-STAR jeans D99999-1234-01',category:'Trousers',brand:'G-STAR'});
});
test('Earlier model hints remain available and their seller-brand rule stays intact',()=>{
 for(const [page,hint] of [
 ['https://www.g-star.com/nl_be/shop/heren/overhemden/d25196-c436-h528',{name:'G-STAR D25196-C436-H528',category:'Shirts',brand:'G-STAR'}],
 ['https://www.jdsports.be/product/brown-adidas-originals-samba-og/19731663_jdsportsbe/',{name:'brown adidas originals samba og',category:'Shoes'}],
 ['https://www.snipes.com/nl-be/p/adidas-originals-samba-og-bruin-103439',{name:'adidas originals samba og bruin',category:'Shoes'}],
 ['https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_6774.html',{name:'Arizona EVA',category:'Shoes',brand:'Birkenstock'}],
 ])assert.deepEqual(observedModelLinkHint(new URL(page as string)),hint);
});
