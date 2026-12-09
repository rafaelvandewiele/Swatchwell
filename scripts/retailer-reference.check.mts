import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizePrivateImportRequestUrl as edgeRequest,productSourceUrl,productLinkRelation} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
import {normalizePrivateImportRequestUrl as clientRequest,normalizeProductSourceUrl,sameProductSourceUrl,matchesImportedProductRequest} from '../packages/shared/src/product-source.ts';
import {suggestProductFromLink} from '../packages/shared/src/product-link-hints.ts';

type Reference={id:string;sample:null|{url:string;expectedCategory:string|null}};
const ledger=JSON.parse(readFileSync(new URL('../docs/retailer-qa-state.json',import.meta.url),'utf8')) as {retailers:Reference[]};
const entries=ledger.retailers.filter((row):row is Reference&{sample:NonNullable<Reference['sample']>}=>row.sample!==null);
const append=(url:string,query:string)=>url+(url.includes('?')?'&':'?')+query;

test('all documented retailer references remain exact across web/mobile and Edge request and source normalisation',()=>{
  assert.ok(entries.length>0);
  for(const {id,sample:{url}} of entries){
    const request=edgeRequest(url);
    assert.ok(request,id+' request rejected');
    assert.equal(clientRequest(url),request,id+' client/Edge mismatch');
    assert.equal(productLinkRelation([request],new URL(url)),'exact',id+' variant changed');
    assert.equal(normalizeProductSourceUrl(request),productSourceUrl(request),id+' stored source mismatch');
    assert.equal(sameProductSourceUrl(url,request),true,id+' stored source identity');
    assert.equal(matchesImportedProductRequest(url,{sourceUrl:productSourceUrl(request)}),true,id+' returned source identity');
    for(const normalize of [edgeRequest,clientRequest]){
      assert.equal(normalize(append(url,'utm_source=fixture&fbclid=fixture')),request,id+' tracking changed variant');
      assert.equal(normalize(append(url,'token=private')),null,id+' opaque token accepted');
      assert.equal(normalize(append(url,'variant=42&variant=43')),null,id+' duplicate variant accepted');
    }
  }
});
test('available link-text hints agree with documented categories and never invent a photo',()=>{
  for(const {id,sample} of entries){
    const hint=suggestProductFromLink(sample.url);
    if(!hint)continue; // Absence of a safe hint is not an import failure.
    if(sample.expectedCategory)assert.equal(hint.category,sample.expectedCategory,id+' wrong link category');
    assert.equal(hint.sourceUrl,normalizeProductSourceUrl(sample.url),id+' hint source');
    assert.equal('image' in hint,false,id+' fabricated image');
    assert.equal('imageUrls' in hint,false,id+' fabricated image URL');
  }
});
