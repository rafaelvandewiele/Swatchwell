import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProductSourceUrl as clientSource,normalizePrivateImportRequestUrl as clientRequest,sameProductSourceUrl,matchesImportedProductRequest} from '../packages/shared/src/product-source.ts';
import {productSourceUrl as edgeSource,normalizePrivateImportRequestUrl as edgeRequest,productLinkRelation} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
import {isActiveImportUrl} from '../packages/shared/src/retailer-release.ts';
const u='https://www.uniqlo.com/nl/nl/products/E462299-000/00';
const m='https://www.massimodutti.com/be/-l00773172';
const w='https://www.weekday.com/en-eu/p/men/t-shirts-and-tops/long-sleeve/great-boxy-long-sleeve-t-shirt-white-navy-stripes-1256964016/';
const e='https://be.ecco.com/product/ecco-soft-7/430003/61623';
test('Uniqlo exact selected colour survives valid size links in client and Edge',()=>{
 for(const page of [u,'https://www.uniqlo.com/be/nl/products/E482460-000/00']){
  const chosen=page+'?colorDisplayCode=68',sized=chosen+'&sizeDisplayCode=004&utm_source=fixture';
  assert.equal(isActiveImportUrl(page),true);
  assert.equal(clientRequest(sized),chosen);assert.equal(edgeRequest(sized),chosen);
  assert.equal(clientSource(sized),chosen);assert.equal(edgeSource(sized),chosen);
  assert.equal(sameProductSourceUrl(chosen,sized),true);
  assert.equal(productLinkRelation([sized],new URL(chosen)),'exact');
  assert.equal(productLinkRelation([chosen],new URL(sized)),'exact');
  assert.equal(matchesImportedProductRequest(sized,{sourceUrl:chosen}),true);
  assert.equal(matchesImportedProductRequest(sized,{sourceUrl:chosen.replace('68','69')}),false);
  assert.equal(matchesImportedProductRequest(sized,{sourceUrl:page}),false);
  assert.equal(productLinkRelation([page],new URL(chosen)),'path');
 }
});
test('Massimo Dutti selected colour remains distinct from defaults, other colours and markets',()=>{
 const a=m+'?pelement=63150453',alias=m.replace('/-l','/cotton-t-shirt-l')+'?pelement=63150453';
 assert.equal(clientRequest(a),a);assert.equal(edgeRequest(a),a);
 assert.equal(sameProductSourceUrl(a,alias),true);
 assert.equal(productLinkRelation([alias],new URL(a)),'exact');
 for(const other of [m,m+'?pelement=63150454',alias.replace('00773172','01902299'),alias.replace('/be/','/nl/')]){
  assert.equal(sameProductSourceUrl(a,other),false,other);
  assert.notEqual(productLinkRelation([other],new URL(a)),'exact',other);
  assert.equal(matchesImportedProductRequest(a,{sourceUrl:other}),false,other);
 }
});
test('Weekday long identity only and ECCO full colour identity',()=>{
 const alias=w.replace('t-shirts-and-tops/long-sleeve/','basics/t-shirts/');
 assert.equal(sameProductSourceUrl(w,alias),true);
 assert.equal(productLinkRelation([alias],new URL(w)),'exact');
 const short=w.replace('1256964016','016');
 for(const [a,b] of [[w,w.replace('1256964016','1256964002')],[w,w.replace('en-eu','nl-nl')],[short,short.replace('long-sleeve/','t-shirts/')],[e,e.replace('61623','12038')]]){
  assert.equal(sameProductSourceUrl(a,b),false,b);
  assert.notEqual(productLinkRelation([b],new URL(a)),'exact',b);
 }
 for(const page of [m,w,e])assert.equal(isActiveImportUrl(page),false);
});
test('All scoped ambiguous and malformed selectors are rejected before metadata matching',()=>{
 const invalid=[
  [u,'?sizeDisplayCode=004'],[u,'?colorDisplayCode=68&sizeDisplayCode=004&sizeDisplayCode=005'],[u,'?colorDisplayCode=68&color=red'],[u,'?colorDisplayCode=68&sizeDisplayCode=999#detail'],
  [m,'?pelement=secret'],[m,'?pelement=63150453&pelement=63150454'],[m,'?pelement=63150453&colorId=003'],
  [w,'?variant=42'],[e,'?color=black']
 ];
 for(const [page,q] of invalid){
  const bad=page+q;
  assert.equal(clientSource(bad),null,bad);assert.equal(edgeSource(bad),null,bad);
  assert.equal(clientRequest(bad),null,bad);assert.equal(edgeRequest(bad),null,bad);
  assert.equal(productLinkRelation([bad],new URL(page)),'unrelated',bad);
  assert.equal(productLinkRelation([page],new URL(bad)),'unrelated',bad);
  assert.equal(matchesImportedProductRequest(page,{sourceUrl:bad}),false,bad);
 }
});
test('A size selector cannot be stripped on an unrelated domain or non-product route',()=>{
 for(const p of ['https://example.org/nl/nl/products/E462299-000/00','https://www.uniqlo.com/nl/nl/cart']){
  const link=p+'?colorDisplayCode=68&sizeDisplayCode=004';
  assert.equal(clientRequest(link),null);assert.equal(edgeRequest(link),null);
 }
});
