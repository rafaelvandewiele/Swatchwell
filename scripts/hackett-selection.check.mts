import {test} from "node:test";
import assert from "node:assert/strict";
import {productLinkRelation,consistentProductLinkRelation,productSourceUrl,normalizePrivateImportRequestUrl as serverNormalize} from "../supabase/functions/import-wardrobe-product/product-evidence.ts";
import {normalizeProductSourceUrl,sameProductSourceUrl,normalizePrivateImportRequestUrl as clientNormalize} from "../packages/shared/src/product-source.ts";
import {hackettSelection,finalPageAsset} from "../supabase/functions/import-wardrobe-product/final-retailer.ts";
const article="https://www.hackett.com/eu/en_be/pd/tailored-fit-washed-oxford-shirt-HM309361513.html";
// Synthetic alternate link for the same selected article. This tests URL
// identity, not publication or availability of that alternate route.
const selected=article.replace("HM309361513.html","HM309361.html?color=513");
const photo="https://images.hackett.com/dw/image/v2/BLRQ_PRD/on/demandware.static/-/Sites-hkt-master-catalog/default/dw5919a9b7/images/hi-res/HM309361_513_01_MO.jpg?q=60&sw=600";
test("Hackett equivalent selected article forms preserve colour and region",()=>{
  const alias=selected.replace("www.hackett.com","hackett.com").replace("tailored-fit-washed-oxford-shirt","renamed-shirt")+"&utm_source=test";
  for(const candidate of [selected,alias,article+"?color=513"]){
    assert.equal(productLinkRelation([candidate],new URL(article)),"exact");
    assert.equal(productLinkRelation([article],new URL(candidate)),"exact");
    assert.equal(sameProductSourceUrl(article,candidate),true);
    assert.equal(finalPageAsset(new URL(photo),new URL(candidate))?.article,"HM309361513");
  }
  assert.equal(consistentProductLinkRelation([selected,article],new URL(article)),"exact");
  for(const candidate of [selected.replace("=513","=800"),article.replace("513.html","800.html"),selected.replace("en_be","en_ie"),selected.replace("HM309361","HM309362"),selected.split("?")[0]]){
    assert.notEqual(productLinkRelation([candidate],new URL(article)),"exact");
    assert.equal(sameProductSourceUrl(article,candidate),false);
  }
});
test("Hackett contradictory and unknown selectors fail closed before any import request",()=>{
  for(const bad of [article+"?color=800",selected+"&color=513",selected+"&variant=3",selected+"&size=M",selected.replace("color=513","COLOR=513"),selected.replace("513","51")]){
    assert.equal(serverNormalize(bad),null,bad);assert.equal(clientNormalize(bad),null,bad);
    assert.equal(productSourceUrl(bad),null,bad);assert.equal(normalizeProductSourceUrl(bad),null,bad);
    assert.notEqual(productLinkRelation([bad],new URL(bad)),"exact",bad);
    assert.notEqual(productLinkRelation([bad],new URL(article)),"exact",bad);
    assert.equal(finalPageAsset(new URL(photo),new URL(bad)),null,bad);
  }
  for(const normalize of [serverNormalize,clientNormalize,productSourceUrl,normalizeProductSourceUrl]){
    assert.equal(normalize(selected+"&utm_source=test"),selected);
    assert.equal(normalize(article+"?color=513&utm_source=test"),article+"?color=513");
  }
  assert.deepEqual(hackettSelection(new URL(selected)),{style:"HM309361",colour:"513"});
});
