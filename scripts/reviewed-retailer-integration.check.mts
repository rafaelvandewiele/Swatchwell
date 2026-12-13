import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProductSourceUrl as clientSource,normalizePrivateImportRequestUrl as clientRequest,sameProductSourceUrl,matchesImportedProductRequest} from '../packages/shared/src/product-source.ts';
import {productSourceUrl as edgeSource,normalizePrivateImportRequestUrl as edgeRequest,productLinkRelation,selectStructuredProduct} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
const torfs='https://www.torfs.be/nl/heren/schoenen/sneakers/lage-sneakers/nike-air-max-witte-sneakers/372919.html';
const arket='https://www.arket.com/en-nl/children/staples/tshirts/product/crew-neckt-shirt-lightblue-0630665125/';
const ralph='https://www.ralphlauren.be/en/custom-fit-striped-oxford-shirt-3616856125179.html';
const bijenkorf='https://www.debijenkorf.be/d/river-woods-polo-met-stretch-4593029728-459302973000000';
const aliasPairs=[
 [torfs,torfs.replace('372919.html','37291908.html')],
 [torfs,torfs.replace('372919.html','37291910.html')],
 [torfs,torfs+'?cgid=Heren-Schoenen-Sneakers-Lagesneakers&utm_source=fixture'],
 ['https://www.torfs.be/nl/heren/schoenen/lage-schoenen/origin-beige-sneakers/36976809.html','https://www.torfs.be/nl/merken/exclusief-bij-torfs/origin-beige-sneakers/369768.html?cgid=Exclusiefbijtorfs'],
 [arket,arket.replace('children/staples/tshirts/','')],
];
for(const [a,b] of aliasPairs)test('actual shared and Edge exact article match: '+b,()=>{
 assert.equal(clientSource(b),edgeSource(b));assert.equal(clientRequest(b),edgeRequest(b));assert.ok(clientRequest(b));
 assert.equal(sameProductSourceUrl(a,b),true);assert.equal(productLinkRelation([b],new URL(a)),'exact');
 assert.equal(productLinkRelation([a],new URL(b)),'exact');assert.equal(matchesImportedProductRequest(a,{sourceUrl:b}),true);
});
for(const page of [torfs,arket])test('actual client/Edge reject ambiguous selection '+page,()=>{
 for(const suffix of ['?color=blue','?variant=42','?token=secret','?color=blue#detail','?cgid=unknown','?cgid=Heren-Schoenen&cgid=Heren-Schoenen','?swatch=01']){
  const bad=page+suffix;
  assert.equal(clientSource(bad),null);assert.equal(edgeSource(bad),null);assert.equal(clientRequest(bad),null);assert.equal(edgeRequest(bad),null);
  assert.equal(sameProductSourceUrl(page,bad),false);assert.equal(productLinkRelation([bad],new URL(page)),'unrelated');
  assert.equal(productLinkRelation([page],new URL(bad)),'unrelated');assert.equal(matchesImportedProductRequest(page,{sourceUrl:bad}),false);
 }
});
test('no accidental comparison key matches, wrong articles, variants or markets',()=>{
 for(const [a,b] of [
 [torfs,torfs.replace('372919','372918')],
 [torfs,'https://www.torfs.be/nl/reviewed-article/372919'],
 [torfs,'https://www.torfs.be/nl/%23reviewed=torfs:372919'],
 [arket,arket.replace('0630665125','0630665001')],
 [arket,arket.replace('en-nl','en-se')],
 [ralph,ralph.replace('3616856125179','100032682')],
 [bijenkorf,bijenkorf.replace('973000000','973500000')],
 ]){assert.equal(sameProductSourceUrl(a,b),false,b);assert.notEqual(productLinkRelation([b],new URL(a)),'exact',b);assert.equal(matchesImportedProductRequest(a,{sourceUrl:b}),false,b);}
});
test('real structured selector identifies exact Torfs colour, not another article',()=>{
 const wrong={url:torfs.replace('372919','372918')},right={url:torfs.replace('372919.html','37291908.html')};
 const group={url:torfs,children:[wrong,right]};
 const r=selectStructuredProduct([wrong,right],[group],g=>('children' in g?g.children:[]) as typeof right[],item=>productLinkRelation([item.url],new URL(torfs)));
 assert.equal(r.product,right);assert.equal(r.matchedVariant,true);assert.equal(r.ambiguous,false);
});
test('unchanged normalisation of other exact product routes',()=>{
 const samples=[
 'https://no-excess.com/products/blue-shirt?utm_source=x&variant=42',
 'https://www.zara.com/be/nl/shirt-p01234567.html?v1=12345678',
 'https://eu.puma.com/be/nl/pd/shoe/123456?swatch=02',
 'https://www.newbalance.be/fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR',
 'https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00.html?color=59X&size=7',
 'https://www.zalando.be/polo-ralph-lauren-poloshirt-dark-blue-po222o0sx-k11.html?size=M',
 'https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-rinse-112118455.html?merchCategory=slot',
 ];
 for(const p of samples){assert.ok(clientRequest(p),p);assert.equal(clientRequest(p),edgeRequest(p),p);assert.equal(clientSource(p),edgeSource(p),p);}
});
