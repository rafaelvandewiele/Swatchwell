import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productLinkRelation, selectStructuredProduct, productSourceUrl, hasMeaningfulProductVariant, normalizePrivateImportRequestUrl as serverNormalize } from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
import { sameProductSourceUrl, normalizePrivateImportRequestUrl as clientNormalize } from '../packages/shared/src/product-source.ts';

test('canonical aliases and known tracking parameters do not change variant identity', () => {
  const page = new URL('https://www.example.com/shirt?color=blue&utm_source=test');
  assert.equal(productLinkRelation(['https://example.com/shirt/?color=blue&fbclid=1'], page), 'exact');
  assert.equal(productLinkRelation(['/shirt?color=red'], page), 'path');
  assert.equal(productLinkRelation(['/shirt'], page), 'path');
  assert.equal(productLinkRelation(['https://example.com.evil.example/shirt?color=blue'], page), 'unrelated');
  assert.equal(productLinkRelation(['https://user@example.com/shirt?color=blue'], page), 'unrelated');
  assert.equal(productLinkRelation(['https://example.com:444/shirt?color=blue'], page), 'unrelated');
  assert.equal(productLinkRelation(['/shirt?color=blue#red'], page), 'path');
  assert.equal(productLinkRelation([undefined, '#product'], page), 'unknown');
});
type Item = { url?: string; variants?: Item[]; name: string };
const red: Item = {url:'/shirt?color=red',name:'red'};
const blue: Item = {url:'/shirt?color=blue',name:'blue'};
const group: Item = {url:'/shirt',name:'group',variants:[red,blue]};
const related: Item = {url:'/jacket',name:'unrelated'};
function select(direct: Item[], groups: Item[], url: string) {
  const page = new URL('https://example.com'+url);
  return selectStructuredProduct(direct, groups, item => item.variants ?? [], item => productLinkRelation([item.url],page));
}
test('the exact variant wins over unrelated standalone product data', () => {
  const result = select([related],[group],'/shirt?color=blue');
  assert.equal(result.product,blue);
  assert.equal(result.group,group);
  assert.equal(result.matchedVariant,true);
});
test('an unresolved group remains ambiguous instead of picking a default child', () => {
  const result = select([],[group],'/shirt?color=green');
  assert.equal(result.product,group);
  assert.equal(result.ambiguous,true);
  const duplicate: Item={...blue,name:'blue duplicate'};
  const duplicated: Item={...group,variants:[blue,duplicate]};
  assert.equal(select([],[duplicated],'/shirt?color=blue').product,duplicated);
  assert.equal(select([],[duplicated],'/shirt?color=blue').ambiguous,true);
});
test('unrelated products and multiple standalone listing items are rejected', () => {
  assert.equal(select([related],[],'/shirt').product,undefined);
  assert.equal(select([{name:'one'},{name:'two'}],[],'/shirt').product,undefined);
  const exact: Item={url:'/shirt',name:'shirt'};
  assert.equal(select([exact],[{url:'/jacket',name:'other group'}],'/shirt').group,undefined);
});
test('source links retain variants without leaking extra query values', () => {
  assert.equal(productSourceUrl('https://www.example.com/shirt?variant=42&dwvar_A1_color=BLUE&utm_source=x&token=private#item'),'https://www.example.com/shirt?variant=42&dwvar_A1_color=BLUE');
  assert.equal(productSourceUrl('https://user:pass@example.com/shirt'),null);
  assert.equal(productSourceUrl('http://example.com/shirt'),null);
  assert.equal(productSourceUrl('javascript:alert(1)'),null);
});

test("Mayerline same-colour canonical evidence agrees between server and clients",()=>{
  const bare="https://www.mayerline.be/nl-be/shop-op-categorie/onze-collectie/blouses/blouse-met-strik/006168WTM.html";
  const good=bare+"?dwvar_006168_color=WTM";
  for(const url of [bare,good,good+"&utm_source=test",bare+"?dwvar_006168WTM_color=wtm"]){
    assert.equal(productLinkRelation([bare],new URL(url)),"exact");
    assert.equal(sameProductSourceUrl(bare,url),true);
    assert.equal(hasMeaningfulProductVariant(new URL(url)),false);
    assert.equal(clientNormalize(url),serverNormalize(url));
  }
  for(const url of [bare+"?dwvar_006168_color=BLD",good+"&dwvar_006168_color=WTM",good+"&variant=123",bare+"?dwvar_006169_color=WTM",
    bare.replace("006168WTM","006168BLD"),bare.replace("006168WTM.html","006168WTM42.html")]){
    assert.notEqual(productLinkRelation([bare],new URL(url)),"exact");
    assert.equal(sameProductSourceUrl(bare,url),false);
    assert.equal(clientNormalize(url),serverNormalize(url));
  }
  assert.equal(productLinkRelation([bare.replace("mayerline.be","example.org")],new URL(good)),"unrelated");
});
