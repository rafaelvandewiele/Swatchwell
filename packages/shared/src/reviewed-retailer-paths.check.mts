import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewedRetailerComparisonPath as compare,reviewedRetailerNavigation as nav,invalidReviewedRetailerSelection as invalid,reviewedRetailerPathHint as hint} from './reviewed-retailer-paths.ts';
const H=(value:string)=>{const u=new URL(value);return hint(u.hostname,u.pathname);};
const air='https://www.torfs.be/nl/heren/schoenen/sneakers/lage-sneakers/nike-air-max-witte-sneakers/372919.html';
const origin='https://www.torfs.be/nl/heren/schoenen/lage-schoenen/origin-beige-sneakers/36976809.html';
const arket='https://www.arket.com/en-nl/children/staples/tshirts/product/crew-neckt-shirt-lightblue-0630665125/';
const ralph='https://www.ralphlauren.be/en/custom-fit-striped-oxford-shirt-3616856125179.html';
const bijenkorf='https://www.debijenkorf.be/d/river-woods-polo-met-stretch-4593029728-459302973000000';
test('Torfs actual six-digit and size-qualified product links preserve the same colour article',()=>{
 for(const value of [air,air.replace('372919.html','37291908.html'),air.replace('372919.html','37291910.html')]){
  assert.equal(compare(new URL(value)),'/nl/#reviewed=torfs:372919');
  assert.equal(H(value)?.category,'Shoes');assert.equal(H(value)?.brand,undefined);assert.equal(H(value)?.opaqueColour,true);
 }
 assert.notEqual(compare(new URL(air)),compare(new URL('https://www.torfs.be/nl/dames/schoenen/sneakers/new-balance-witte-schoenen/36609911.html')));
});
test('Torfs observed catalogue navigation is scoped to the article and audience',()=>{
 const reax='https://www.torfs.be/nl/heren/schoenen/sneakers/lage-sneakers/nike-reax-witte-sneakers/380421.html?cgid=Heren-Schoenen-Sneakers-Lagesneakers';
 assert.equal(nav(new URL(reax),'cgid'),true);assert.equal(invalid(new URL(reax)),false);
 const brand='https://www.torfs.be/nl/merken/exclusief-bij-torfs/origin-beige-sneakers/369768.html?cgid=Exclusiefbijtorfs';
 assert.equal(compare(new URL(brand)),compare(new URL(origin)));assert.equal(nav(new URL(brand),'cgid'),true);
 for(const suffix of ['?cgid=Dames-Schoenen','?cgid=secret','?cgid=Heren-Schoenen&cgid=Heren-Schoenen','?color=blue','?variant=42','?token=secret','?color=blue#detail']){
  assert.equal(invalid(new URL(air+suffix)),true,suffix);assert.equal(compare(new URL(air+suffix)),null);
 }
 assert.equal(nav(new URL('https://www.torfs.be/nl/heren/schoenen/sneakers/?cgid=Heren-Schoenen'),'cgid'),false);
});
test('Torfs refuses categories, spoofed hosts and wrong article lengths',()=>{
 for(const v of ['https://www.torfs.be/nl/heren/schoenen/sneakers/',air.replace('372919','37291'),air.replace('372919','372919001'),air.replace('/heren/','/account/'),air.replace('nike-air-max-witte-sneakers','gift-card-shoes'),air.replace('torfs.be','torfs.be.example.org')])assert.equal(H(v),null,v);
});
test('ARKET historical T-shirt paths and direct form retain the full selected ID',()=>{
 assert.equal(H(arket)?.slug,'crew-neck-t-shirt-lightblue');assert.equal(H(arket)?.category,'T-shirts');
 assert.equal(compare(new URL(arket)),'/en-nl/#reviewed=arket:0630665125');
 const direct=arket.replace('children/staples/tshirts/',''); // synthetically checks the route alias, not a live retrieval
 assert.equal(compare(new URL(direct)),compare(new URL(arket)));
 assert.notEqual(compare(new URL(arket.replace('0630665125','0630665001'))),compare(new URL(arket)));
 assert.notEqual(compare(new URL(arket.replace('en-nl','en-se'))),compare(new URL(arket)));
 const beige='https://www.arket.com/en-eu/men/tshirt/product/220-gsm-relaxed-t-shirt-beige-0527611108/';
 assert.equal(H(beige)?.category,'T-shirts');
 const blue='https://www.arket.com/en-nl/product/arket-active-tech-t-shirt-bright-blue-1319753010/';
 const black=blue.replace('bright-blue-1319753010','black-1319753009');
 assert.notEqual(compare(new URL(blue)),compare(new URL(black)));
 for(const v of [arket+'?variant=42',arket+'?color=black',arket+'?token=secret#color'])assert.equal(invalid(new URL(v)),true);
 assert.equal(invalid(new URL(arket+'?utm_source=fixture')),false);
});
test('ARKET does not use misleading breadcrumbs, unsupported pages or invalid code lengths',()=>{
 for(const v of [arket.replace('crew-neckt-shirt','wool-jacket'),arket.replace('crew-neckt-shirt-lightblue','gift-card-t-shirt'),arket.replace('0630665125','630665125'),arket.replace('children','account'),arket.replace('arket.com','arket.com.evil.example')])assert.equal(H(v),null,v);
});
test('Ralph Lauren EAN-13 item route, checksum and language are retained',()=>{
 for(const v of [ralph,'https://www.ralphlauren.be/fr/chemise-oxford-a-rayures-coupe-ajustee-3616856125179.html']){
  assert.equal(H(v)?.brand,'Ralph Lauren');assert.equal(H(v)?.opaqueColour,true);assert.equal(compare(new URL(v)),null);
 }
 assert.equal(H(ralph.replace('5179','5178')),null);assert.equal(H(ralph.replace('ralphlauren.be','ralphlauren.be.evil.example')),null);
});
test('de Bijenkorf distinct selected variant links remain opaque, not the seller brand',()=>{
 for(const v of [bijenkorf,bijenkorf.replace('973000000','973500000')]){assert.equal(H(v)?.brand,'River Woods');assert.equal(H(v)?.slug,'polo-met-stretch');assert.equal(H(v)?.opaqueColour,true);assert.equal(compare(new URL(v)),null);}
 const r='https://www.debijenkorf.be/d/ralph-lauren-custom-fit-overhemd-van-linnen-6774035238-677403553700000';assert.equal(H(r)?.brand,'Ralph Lauren');
 assert.equal(H(r.replace('ralph-lauren-',''))?.brand,undefined);
 for(const v of [bijenkorf.replace('973000000','97300000'),bijenkorf.replace('/d/','/l/'),bijenkorf.replace('river-woods-polo-met-stretch','gift-card-polo'),bijenkorf.replace('debijenkorf.be','debijenkorf.be.example.org')])assert.equal(H(v),null,v);
});
test('every route rejects escaped separators and non-product navigation',()=>{
 for(const v of [air,arket,ralph,bijenkorf]){
  const u=new URL(v);assert.equal(hint(u.hostname,u.pathname.replace('/','/%2f')),null);
  assert.equal(hint(u.hostname,'/account'),null);
 }
});
