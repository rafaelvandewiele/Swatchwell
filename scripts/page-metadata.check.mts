import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageMetadataEvidence} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
const base='https://www.brooklyn.be/products/shirt';
const page=new URL(base+'?color=blue');

test('all declared page identities must agree, not only the first Open Graph URL',()=>{
  const exact=page.href;
  assert.deepEqual(pageMetadataEvidence([exact,exact+'&utm_source=test'],page,false),{relation:'exact',usable:true});
  for(const other of [base,base+'?color=red','/products/jacket',exact+'#red','https://foreign.example/products/shirt?color=blue','', '#product',undefined]){
    assert.deepEqual(pageMetadataEvidence([exact,other],page,false),{relation:'conflicting',usable:false},String(other));
    assert.deepEqual(pageMetadataEvidence([other,exact],page,true),{relation:'conflicting',usable:false},String(other));
  }
  assert.deepEqual(pageMetadataEvidence([base+'?color=red'],page,false),{relation:'conflicting',usable:false});
});
test('legacy absent-page-metadata fallback remains distinct from explicit contradictions',()=>{
  assert.deepEqual(pageMetadataEvidence([],new URL(base),false),{relation:'absent',usable:true});
  assert.deepEqual(pageMetadataEvidence([],page,false),{relation:'absent',usable:true});
  assert.deepEqual(pageMetadataEvidence([],new URL(base),true),{relation:'absent',usable:false});
  assert.deepEqual(pageMetadataEvidence([page.href],page,true),{relation:'exact',usable:true});
});
test('article aliases and documented navigation remain exact, never a different colour or market',()=>{
  const zalando=new URL('https://www.zalando.be/oxford-shirt-dark-blue-qs122d0j2-k11.html?size=42');
  const canonical='https://www.zalando.be/renamed-shirt-qs122d0j2-k11.html';
  assert.deepEqual(pageMetadataEvidence([canonical],zalando,true),{relation:'exact',usable:true});
  const french=canonical.replace('www.zalando.be','fr.zalando.be');
  assert.deepEqual(pageMetadataEvidence([canonical,french],zalando,true),{relation:'exact',usable:true});
  for(const other of [canonical.replace('-k11','-a11'),french.replace('-k11','-a11'),canonical.replace('www.zalando.be','www.zalando.fr'),canonical.replace('www.zalando.be','www.zalando.nl'),canonical+'?color=red']){
    assert.equal(pageMetadataEvidence([canonical,other],zalando,true).usable,false,other);
  }
  const ct=new URL('https://www.charlestyrwhitt.com/eu/en_IE/shirt/FOB0001WHT.html?sourceCode=TEST');
  assert.equal(pageMetadataEvidence([ct.origin+ct.pathname],ct,false,key=>key==='sourceCode').relation,'exact');
});
