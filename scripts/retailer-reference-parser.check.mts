import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseProduct,retailerUrl} from '../supabase/functions/import-wardrobe-product/product.ts';
import {normalizePrivateImportRequestUrl} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';

type Reference={id:string;sample:null|{url:string;expectedCategory:string|null}};
const ledger=JSON.parse(readFileSync(new URL('../docs/retailer-qa-state.json',import.meta.url),'utf8')) as {retailers:Reference[]};
// Actual documented links, controlled structured data. This proves route
// and metadata compatibility only, not current live responses or photos.
test('all documented product URLs accept exact structured category metadata',()=>{
  const entries=ledger.retailers.filter((row):row is Reference&{sample:NonNullable<Reference['sample']>}=>row.sample!==null);
  assert.ok(entries.length>0);
  for(const {id,sample} of entries){
    const request=normalizePrivateImportRequestUrl(sample.url);
    assert.ok(request,id);assert.equal(retailerUrl(request)?.retailer,id);
    const category=sample.expectedCategory??'Shirts';
    const html='<script type="application/ld+json">'+JSON.stringify({'@type':'Product',url:request,name:'Fixture model 12345',brand:'Fixture',color:'Blue',category})+'</script>';
    const result=parseProduct(html,new URL(request));
    assert.equal(result?.name,'Fixture model 12345',id);
    assert.equal(result?.category,category,id);
    assert.deepEqual(result?.imageUrls,[],id+' must not invent a photo');
  }
});
