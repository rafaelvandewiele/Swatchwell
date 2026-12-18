import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zalandoArticleSku,zalandoSizeNavigation,invalidBelgianZalandoSelection,zalandoKnownLocalArticle} from './zalando-link-policy.ts';
import {isKnownRetailerNavigation} from './retailer-navigation.ts';
import {isActiveImportUrl,ACTIVE_IMPORT_RETAILER_IDS} from './retailer-release.ts';
const cases=[
 ['AMI Paris','https://www.amiparis.com/en-be/collections/men-shirts','https://www.amiparis.com/en-be/collections/men-shirts/products/fixture-shirt'],
 ['Arte Antwerp','https://arte-antwerp.com/collections/shirts','https://arte-antwerp.com/products/fixture-shirt'],
 ['Bellerose','https://bellerose.com/collections/men-shirts','https://bellerose.com/products/fixture-shirt'],
 ['Brooklyn','https://www.brooklyn.be/nl/heren/hemden','https://www.brooklyn.be/nl/fixture-blue-shirt-201887186-1264'],
 ['Charles Tyrwhitt','https://www.charlestyrwhitt.com/eu/en_IE/mens-shirts/','https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html'],
 ['Colorful Standard','https://colorfulstandard.com/collections/tees','https://colorfulstandard.com/products/fixture-blue-tee'],
 ['Dan John','https://danjohn.com/en-de/collections?page=2','https://danjohn.com/en-de/products/fixture-shirt'],
 ['e5','https://www.e5.be/nl/heren/herenkleding/hemden','https://www.e5.be/nl/fixture-blue-shirt-12345678-1234567'],
 ['No Excess','https://no-excess.com/collections/shirts','https://no-excess.com/products/sedoc-travel-shirt-dark-brown'],
 ['Uniqlo','https://www.uniqlo.com/be/en/men/shirts-and-polos','https://www.uniqlo.com/be/nl/products/E482460-000/00'],
] as const;
for(const [name,category,article] of cases)test(name+' category is not a product; exact article is not blocked',()=>{
 assert.equal(isActiveImportUrl(category),true);
 assert.equal(isKnownRetailerNavigation(category),true);
 assert.equal(isKnownRetailerNavigation(new URL(category)),true);
 assert.equal(isKnownRetailerNavigation(category+(category.includes('?')?'&':'?')+'utm_source=fixture'),true);
 assert.equal(isKnownRetailerNavigation(article),false);
 const spoof=new URL(category);spoof.hostname+='.example.org';assert.equal(isKnownRetailerNavigation(spoof),false);
});
test('Scope stays at ten and rejects no arbitrary unreviewed host',()=>{
 assert.equal(ACTIVE_IMPORT_RETAILER_IDS.length,10);
 for(const value of [null,42,'http://arte-antwerp.com/collections/shirts','https://user@arte-antwerp.com/collections/shirts','https://arte-antwerp.com:444/collections/shirts','https://www.zalando.be/','https://example.org/collections/shirts'])assert.equal(isKnownRetailerNavigation(value),false);
 for(const page of ['https://www.e5.be/nl/acties/outlet','https://www.uniqlo.com/be/nl/','https://www.uniqlo.com/be/nl/men','https://www.brooklyn.be/nl/heren','https://no-excess.com/pages/fixture','https://www.e5.be/nl/heren/herenkleding/basics/hemden']){
  assert.equal(isKnownRetailerNavigation(page),!page.includes('/pages/'));
 }
});
const z='https://www.zalando.be/polo-ralph-lauren-basic-slim-fit-poloshirt-po222p0cr-k15.html';
const fr='https://fr.zalando.be/polo-ralph-lauren-long-sleeve-t-shirt-a-manches-longues-spring-navy-heather-po222p0mb-k11.html';
const nl='https://www.zalando.be/polo-ralph-lauren-custom-slim-fit-mesh-polo-shirt-longsleeve-pale-cream-po222p0lk-a11.html';
test('Zalando actual lowercase size does not select another colour',()=>{
 for(const value of ['s','S','m','XL','xxl','2xl','42','42.5']){
  const page=new URL(z+'?size='+value+'&utm_source=fixture');
  assert.equal(zalandoArticleSku(page),'PO222P0CR-K15');
  assert.equal(zalandoSizeNavigation(page,'size'),true);
  assert.equal(invalidBelgianZalandoSelection(page),false);
 }
});
test('Ambiguous Belgian selectors cannot disappear during source normalization',()=>{
 for(const suffix of ['?size=','?size=abc','?size=0','?size=S&size=M','?Size=s','?size=s&color=red','?variant=123','?token=secret','?size=s&unknown=42','?color=red#detail']){
  assert.equal(invalidBelgianZalandoSelection(new URL(z+suffix)),true,suffix);
 }
 for(const page of [z.replace('zalando.be','example.org'),z.replace('zalando.be','zalando.be.example.org'),'https://www.zalando.be/heren-kleding-hemden/'])assert.equal(zalandoArticleSku(new URL(page)),null);
 assert.equal(invalidBelgianZalandoSelection(new URL(z.replace('zalando.be','zalando.nl')+'?variant=123')),false);
});
test('Exact observed NL and FR articles are polos despite misleading slugs',()=>{
 for(const page of [nl,fr]){
  const hint=zalandoKnownLocalArticle(new URL(page));
  assert.equal(hint?.category,'Polo shirts');assert.equal(hint?.brand,'Polo Ralph Lauren');assert.equal(Object.hasOwn(hint!,'color'),false);
  assert.deepEqual(zalandoKnownLocalArticle(new URL(page+'?size=s')),hint);
  assert.equal(zalandoKnownLocalArticle(new URL(page+'?variant=123')),null);
 }
 for(const page of [nl.replace('a11.html','a12.html'),fr.replace('k11.html','k12.html'),nl.replace('zalando.be','zalando.nl'),nl.replace('zalando.be','zalando.be.example.org')])assert.equal(zalandoKnownLocalArticle(new URL(page)),null);
 assert.equal(isActiveImportUrl(z),false);
});
