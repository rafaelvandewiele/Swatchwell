import {test} from 'vitest';
import assert from 'node:assert/strict';
import {normalizeProductSourceUrl,normalizePrivateImportRequestUrl,sameProductSourceUrl,matchesImportedProductRequest} from './product-source';
import {productSourceUrl,normalizePrivateImportRequestUrl as edgeRequest,hasMeaningfulProductVariant,productLinkRelation} from '../../../supabase/functions/import-wardrobe-product/product-evidence.ts';
const base='https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317';
test('PUMA exact colour survives manual and private normalization, without marketing data',()=>{
 const blue=base+'?swatch=02',other=base+'?swatch=01';
 for(const normalize of [normalizeProductSourceUrl,normalizePrivateImportRequestUrl,productSourceUrl,edgeRequest])assert.equal(normalize(blue+'&utm_source=test'),blue);
 assert.equal(sameProductSourceUrl(blue,other),false);
 assert.equal(sameProductSourceUrl(blue,base),false);
 assert.equal(matchesImportedProductRequest(blue,{sourceUrl:other}),false);
 assert.equal(matchesImportedProductRequest(blue,{sourceUrl:blue}),true);
 assert.equal(hasMeaningfulProductVariant(new URL(blue)),true);
 assert.equal(productLinkRelation([other],new URL(blue)),'path');
});
test('PUMA colour selector is not a generic allowlist expansion',()=>{
 for(const suffix of ['?swatch=02&swatch=03','?swatch=2','?swatch=red','?Swatch=02','?swatch=02&Swatch=03']){
  const value=base+suffix;
  for(const normalize of [normalizeProductSourceUrl,normalizePrivateImportRequestUrl,productSourceUrl,edgeRequest])assert.equal(normalize(value),null,value);
 }
 for(const value of ['https://example.com/pd/694317?swatch=02','https://eu.puma.com.evil.example/be/nl/pd/shirt/694317?swatch=02','https://eu.puma.com/be/nl/account?swatch=02']){
  assert.equal(normalizePrivateImportRequestUrl(value),null);
  assert.equal(edgeRequest(value),null);
 }
});

test('Shopify option_values IDs survive exact client/Edge normalization',()=>{
 const raw='https://colorfulstandard.com/products/oxford-shirt?option_values=501%2C702&utm_source=test';
 const clean='https://colorfulstandard.com/products/oxford-shirt?option_values=501%2C702';
 for(const normalize of [normalizeProductSourceUrl,normalizePrivateImportRequestUrl,productSourceUrl,edgeRequest])assert.equal(normalize(raw),clean);
 assert.equal(hasMeaningfulProductVariant(new URL(clean)),true);
 assert.equal(sameProductSourceUrl(clean,clean.replace('501%2C702','503%2C704')),false);
 for(const suffix of ['?option_values=0,702','?option_values=501,702,903,1004','?option_values=invalid']){
  assert.equal(normalizePrivateImportRequestUrl('https://colorfulstandard.com/products/oxford-shirt'+suffix),null);
  assert.equal(edgeRequest('https://colorfulstandard.com/products/oxford-shirt'+suffix),null);
 }
});

test('Shopify locale/market URL, collection handle, variant ID, SKU and option order are preserved',()=>{
 const source='https://colorfulstandard.com/en-be/collections/ss26/products/oxford-shirt?variant=101&sku=NAVY-M&option_values=702%2C501';
 for(const normalize of [normalizeProductSourceUrl,normalizePrivateImportRequestUrl,productSourceUrl,edgeRequest])assert.equal(normalize(source),source);
 const reordered=source.replace('702%2C501','501%2C702');
 assert.equal(sameProductSourceUrl(source,reordered),false);
 assert.equal(productLinkRelation([reordered],new URL(source)),'path');
});
