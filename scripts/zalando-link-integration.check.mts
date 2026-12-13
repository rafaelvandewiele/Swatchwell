import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProductSourceUrl as clientSource,normalizePrivateImportRequestUrl as clientRequest,sameProductSourceUrl,matchesImportedProductRequest} from '../packages/shared/src/product-source.ts';
import {productSourceUrl as edgeSource,normalizePrivateImportRequestUrl as edgeRequest,productLinkRelation} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
const page='https://www.zalando.be/polo-ralph-lauren-basic-slim-fit-poloshirt-po222p0cr-k15.html';
test('Belgian lowercase selected size preserves exact colour article in client and Edge',()=>{
 for(const size of ['s','S','m','XL','2xl','42.5']){
  const sized=page+'?size='+size+'&utm_source=fixture';
  assert.equal(clientSource(sized),page);
  assert.equal(edgeSource(sized),page);
  assert.equal(clientRequest(sized),page);
  assert.equal(edgeRequest(sized),page);
  assert.equal(sameProductSourceUrl(page,sized),true);
  assert.equal(productLinkRelation([sized],new URL(page)),'exact');
  assert.equal(matchesImportedProductRequest(sized,{sourceUrl:page}),true);
 }
});
test('Belgian contradictory selectors never collapse to the requested article',()=>{
 for(const suffix of ['?size=','?size=invalid','?size=M&size=L','?Size=s','?size=s&color=red','?variant=123','?token=secret','?color=red#details']){
  const bad=page+suffix;
  assert.equal(clientSource(bad),null,bad);assert.equal(edgeSource(bad),null,bad);
  assert.equal(clientRequest(bad),null,bad);assert.equal(edgeRequest(bad),null,bad);
  assert.equal(sameProductSourceUrl(page,bad),false,bad);
  assert.equal(productLinkRelation([bad],new URL(page)),'unrelated',bad);
  assert.equal(productLinkRelation([page],new URL(bad)),'unrelated',bad);
  assert.equal(matchesImportedProductRequest(page,{sourceUrl:bad}),false,bad);
 }
});
test('Belgian language aliases do not change the full selected SKU or country',()=>{
 // This is a synthetic alias for an observed full SKU, not a live FR response.
 const alias='https://fr.zalando.be/polo-ralph-lauren-polo-bleu-po222p0cr-k15.html?size=s';
 assert.equal(sameProductSourceUrl(page,alias),true);
 assert.equal(productLinkRelation([alias],new URL(page)),'exact');
 for(const other of [page.replace('k15.html','q11.html'),page.replace('zalando.be','zalando.nl'),alias.replace('k15.html','k16.html')]){
  assert.equal(sameProductSourceUrl(page,other),false,other);
  assert.notEqual(productLinkRelation([other],new URL(page)),'exact',other);
 }
});
