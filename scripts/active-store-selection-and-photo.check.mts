import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProductSourceUrl as clientSource,normalizePrivateImportRequestUrl as clientRequest,sameProductSourceUrl,matchesImportedProductRequest} from '../packages/shared/src/product-source.ts';
import {productSourceUrl as edgeSource,normalizePrivateImportRequestUrl as edgeRequest,productLinkRelation} from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
import {e5SelectedArticle as clientArticle} from '../packages/shared/src/storefront-selection.ts';
import {e5SelectedArticle as edgeArticle} from '../supabase/functions/import-wardrobe-product/storefront-selection.ts';
import {e5PublishedPhoto,e5PhotoResponse,isE5NestedMediaPath,isE5PublishedMediaPath} from '../supabase/functions/import-wardrobe-product/e5-photo.ts';
import {isActiveImportUrl} from '../packages/shared/src/retailer-release.ts';
const nl='https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249';
const fr='https://www.e5.be/fr/matinique-chemise-bleue-regular-fit-30205626-8337249';
const other='https://www.e5.be/nl/matinique-wit-hemd-met-grijs-gestreept-motief-regular-fit-30209431-8486991';
const nlPhoto='https://cdn.e5.be/products/magento/medium/blauw-hemd-regular-fit-matinique-8337249-10.jpg';
const frPhoto='https://cdn.e5.be/products/magento/medium/chemise-bleue-regular-fit-matinique-8337249-10.jpg';
const wrapper=(p:string)=>'https://www.e5.be/media/catalog/product/'+p;
for(const [page,photo] of [[nl,nlPhoto],[fr,frPhoto]])test('e5 exact published article and malformed nested image URL: '+page,()=>{
 const p=new URL(page),direct=new URL(photo),nested=new URL(wrapper(photo));
 assert.equal(isActiveImportUrl(page),true);
 assert.deepEqual(clientArticle(p),{style:'30205626',article:'8337249'});
 assert.deepEqual(edgeArticle(p),clientArticle(p));
 assert.equal(e5PublishedPhoto(direct,p)?.href,photo);
 assert.equal(isE5NestedMediaPath(nested),true);
 assert.equal(isE5PublishedMediaPath(direct),true);
 assert.equal(isE5PublishedMediaPath(nested),false);
 assert.equal(e5PublishedPhoto(nested,p)?.href,photo);
 assert.equal(e5PhotoResponse(direct,p,direct),true);
 assert.equal(e5PhotoResponse(nested,p,direct),false);
 assert.equal(e5PhotoResponse(direct,p,nested),false);
 const second=photo.replace('-10.jpg','-11.jpg');
 assert.equal(e5PublishedPhoto(new URL(second),p)?.href,second);
 assert.equal(e5PhotoResponse(new URL(second),p,direct),false);
 const primary=photo.replace('-10.jpg','.jpg');
 assert.equal(e5PublishedPhoto(new URL(primary),p)?.href,primary);
 assert.equal(e5PublishedPhoto(new URL(wrapper(primary)),p)?.href,primary);
 assert.equal(e5PhotoResponse(new URL(primary),p,new URL(primary)),true);
 assert.equal(e5PhotoResponse(new URL(primary),p,direct),false);
 assert.equal(e5PhotoResponse(direct,p,new URL(primary)),false);
 assert.equal(e5PublishedPhoto(new URL(primary.replace('8337249','8486991')),p),null);
});
test('e5 cross-language equivalence is limited to the documented same article, not style or colour substitution',()=>{
 assert.equal(clientRequest(nl+'?utm_source=fixture'),nl);assert.equal(edgeRequest(fr+'?utm_source=fixture'),fr);
 assert.equal(sameProductSourceUrl(nl,fr),true);
 assert.equal(productLinkRelation([fr],new URL(nl)),'exact');
 assert.equal(productLinkRelation([nl],new URL(fr)),'exact');
 assert.equal(matchesImportedProductRequest(nl,{sourceUrl:fr}),true);
 assert.deepEqual(clientArticle(new URL(other)),{style:'30209431',article:'8486991'});
 assert.equal(sameProductSourceUrl(nl,other),false);
 assert.equal(productLinkRelation([other],new URL(nl)),'unrelated');
 for(const different of [nl.replace('8337249','8337250'),nl.replace('30205626','30205627'),fr.replace('matinique-chemise-bleue','unverified-shirt'),nl.replace('e5.be','e5mode.be')]){
  assert.equal(sameProductSourceUrl(nl,different),false,different);
  assert.notEqual(productLinkRelation([different],new URL(nl)),'exact',different);
 }
 assert.equal(e5PublishedPhoto(new URL(nlPhoto),new URL(other)),null);
 assert.equal(e5PhotoResponse(new URL(frPhoto),new URL(nl),new URL(nlPhoto)),false);
});
test('e5 rejects foreign embedded hosts, other articles, unknown transforms and unrelated assets',()=>{
 for(const bad of [nlPhoto.replace('8337249','8486991'),nlPhoto.replace('cdn.e5.be','cdn.e5.be.example.org'),nlPhoto.replace('cdn.e5.be','cdn.e5mode.be'),nlPhoto.replace('/medium/','/small/'),nlPhoto+'?width=1800',nlPhoto+'#view',nlPhoto.replace('-10.jpg','-main.jpg'),nlPhoto.replace('-10.jpg','-1.jpg'),nlPhoto.replace('-10.jpg','-100.jpg'),nlPhoto.replace('https://','http://'),wrapper(nlPhoto.replace('cdn.e5.be','example.org')),wrapper(nlPhoto.replace('https://','http://')),wrapper(nlPhoto).replace('www.e5.be','example.org'),wrapper(nlPhoto)+'?crop=1',wrapper(nlPhoto).replace('https://cdn','https:%2f%2fcdn')]){
  assert.equal(e5PublishedPhoto(new URL(bad),new URL(nl)),null,bad);
  assert.equal(e5PhotoResponse(new URL(bad),new URL(nl),new URL(nlPhoto)),false,bad);
 }
});
test('e5 unknown selection cannot be erased by either normalizer or a fragment',()=>{
 for(const q of ['?color=blue','?variant=42','?color=blue&color=red','?token=secret','?size=M','?variant=42#details']){
  const bad=nl+q;
  assert.equal(clientSource(bad),null,bad);assert.equal(edgeSource(bad),null,bad);
  assert.equal(clientRequest(bad),null,bad);assert.equal(edgeRequest(bad),null,bad);
  assert.equal(productLinkRelation([bad],new URL(nl)),'unrelated',bad);
  assert.equal(productLinkRelation([nl],new URL(bad)),'unrelated',bad);
  assert.equal(e5PublishedPhoto(new URL(nlPhoto),new URL(bad)),null,bad);
 }
 for(const url of ['https://www.e5.be/nl/heren/herenkleding/hemden','https://www.e5.be/nl/blauw-hemd-8337249',nl.replace('e5.be','e5.be.example.org')])assert.equal(clientArticle(new URL(url)),null,url);
});
test('Uniqlo Belgian English selected size links use the same validated contract as Dutch and French',()=>{
 const page='https://www.uniqlo.com/be/en/products/E486578-000/00',chosen=page+'?colorDisplayCode=65',sized=chosen+'&sizeDisplayCode=004&utm_source=fixture';
 assert.equal(isActiveImportUrl(chosen),true);
 assert.equal(clientRequest(sized),chosen);assert.equal(edgeRequest(sized),chosen);
 assert.equal(clientSource(sized),chosen);assert.equal(edgeSource(sized),chosen);
 assert.equal(sameProductSourceUrl(chosen,sized),true);
 assert.equal(matchesImportedProductRequest(sized,{sourceUrl:chosen}),true);
 assert.equal(productLinkRelation([sized],new URL(chosen)),'exact');
 for(const bad of [page+'?sizeDisplayCode=004',chosen+'&sizeDisplayCode=999',chosen+'&sizeDisplayCode=004&sizeDisplayCode=005',chosen+'&colorDisplayCode=66',chosen+'&variant=42']){
  assert.equal(clientRequest(bad),null,bad);assert.equal(edgeRequest(bad),null,bad);
  assert.equal(clientSource(bad),null,bad);assert.equal(edgeSource(bad),null,bad);
  assert.equal(productLinkRelation([bad],new URL(chosen)),'unrelated',bad);
 }
 assert.equal(sameProductSourceUrl(chosen,chosen.replace('/be/en/','/be/nl/')),false);
});
test('e5 media detection does not broaden the historical CDN allowlist or reclassify legacy paths',()=>{
 for(const value of [nlPhoto.replace('/medium/','/large/'),nlPhoto.replace('cdn.e5.be','cdn.e5.be.example.org'),'https://cdn.e5.be/products/blauw-hemd-regular-fit-matinique-8337249.jpg','https://cdn.e5.be/front.jpg'])assert.equal(isE5PublishedMediaPath(new URL(value)),false,value);
 for(const value of [wrapper(nlPhoto),wrapper(nlPhoto.replace('cdn.e5.be','example.org')),wrapper(nlPhoto).replace('https://cdn','https:%2f%2fcdn')])assert.equal(isE5NestedMediaPath(new URL(value)),true,value);
});
