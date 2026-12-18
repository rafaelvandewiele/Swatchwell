import {test} from 'node:test';
import assert from 'node:assert/strict';
import {invalidStorefrontSelection,storefrontSizeNavigation,storefrontComparisonPath,storefrontPathHint} from './storefront-selection.ts';
const url=(s:string)=>new URL(s);
const hint=(s:string)=>{const u=url(s);return storefrontPathHint(u.hostname,u.pathname);};
const uniqlo='https://www.uniqlo.com/nl/nl/products/E462299-000/00';
const beUniqlo='https://www.uniqlo.com/be/nl/products/E482460-000/00';
const massimo='https://www.massimodutti.com/be/-l00773172';
const weekday='https://www.weekday.com/en-eu/p/men/t-shirts-and-tops/long-sleeve/great-boxy-long-sleeve-t-shirt-white-navy-stripes-1256964016/';
const monki='https://www.weekday.com/en-eu/p/women/shirts-and-blouses/shirts/fitted-buttoned-shirt-white-1334411001/';
const shortWeekday='https://www.weekday.com/en-eu/p/men/shirts/short-sleeve/charlie-short-sleeve-shirt-white-003/';
const ecco='https://be.ecco.com/product/ecco-soft-7/430003/61623';
test('Uniqlo current selected colour and ordinary size can coexist',()=>{
 for(const page of [uniqlo,beUniqlo]){
  const u=url(page+'?colorDisplayCode=68&sizeDisplayCode=004&utm_source=fixture');
  assert.equal(invalidStorefrontSelection(u),false);
  assert.equal(storefrontSizeNavigation(u,'sizeDisplayCode'),true);
  assert.equal(storefrontSizeNavigation(u,'colorDisplayCode'),false);
  assert.equal(invalidStorefrontSelection(url(page)),false);
  assert.equal(invalidStorefrontSelection(url(page+'?colorDisplayCode=09')),false);
 }
});
test('Uniqlo strips no unproven or conflicting selection',()=>{
 for(const q of ['sizeDisplayCode=004','colorDisplayCode=9&sizeDisplayCode=004','colorDisplayCode=68&sizeDisplayCode=000','colorDisplayCode=68&sizeDisplayCode=999','colorDisplayCode=68&sizeDisplayCode=004&sizeDisplayCode=005','colorDisplayCode=68&colorDisplayCode=69&sizeDisplayCode=004','colorDisplayCode=68&color=red&sizeDisplayCode=004','ColorDisplayCode=68&sizeDisplayCode=004','colorDisplayCode=68&SizeDisplayCode=004','colorDisplayCode=68&sizeDisplayCode=004&token=secret']){
  const u=url(uniqlo+'?'+q);assert.equal(invalidStorefrontSelection(u),true,q);assert.equal(storefrontSizeNavigation(u,'sizeDisplayCode'),false,q);
 }
 assert.equal(invalidStorefrontSelection(url(uniqlo+'?colorDisplayCode=68&sizeDisplayCode=secret#detail')),true);
 for(const page of ['https://example.org/nl/nl/products/E462299-000/00','https://www.uniqlo.com/nl/nl/cart','https://www.uniqlo.com/nl/nl/products/E462299-000/00/extra'])assert.equal(storefrontSizeNavigation(url(page+'?colorDisplayCode=68&sizeDisplayCode=004'),'sizeDisplayCode'),false);
});
test('Massimo Dutti selected colour numbers stay explicit; aliases retain article and market',()=>{
 for(const colour of ['63150453','63150454']){
  const q='?pelement='+colour;
  assert.equal(invalidStorefrontSelection(url(massimo+q)),false);
  assert.equal(storefrontComparisonPath(url(massimo+q)),storefrontComparisonPath(url(massimo.replace('/-l','/cotton-t-shirt-l')+q)));
 }
 assert.equal(storefrontComparisonPath(url(massimo)),null);
 assert.notEqual(storefrontComparisonPath(url(massimo+'?pelement=63150453')),storefrontComparisonPath(url(massimo.replace('00773172','01902299')+'?pelement=63150453')));
 for(const q of ['pelement=secret','pelement=63150453&pelement=63150454','pelement=63150453&colorId=003','pelement=63150453&variant=other','Pelement=63150453'])assert.equal(invalidStorefrontSelection(url(massimo+'?'+q)),true,q);
 assert.equal(storefrontComparisonPath(url(massimo.replace('/be/','/nl/')+'?pelement=63150453')),null);
});
test('Opaque Massimo Dutti IDs only receive documented editable titles',()=>{
 assert.equal(hint(massimo)?.slug,'Cotton T-shirt');
 assert.equal(hint(massimo.replace('00773172','01902299'))?.slug,'Regular fit linen shirt');
 assert.equal(hint(massimo.replace('00773172','01965276'))?.slug,'Linen shirt');
 assert.equal(hint(massimo.replace('00773172','02006284'))?.slug,'Regular fit check shirt');
 assert.equal(hint(massimo.replace('00773172','99999999')),null);
});
test('Weekday and Monki long IDs and short variants do not imply a clothing brand',()=>{
 for(const page of [weekday,monki,shortWeekday]){
  assert.ok(hint(page));assert.equal(hint(page)?.brand,undefined);assert.equal(hint(page)?.opaqueColour,true);
  assert.equal(invalidStorefrontSelection(url(page+'?utm_source=fixture')),false);
  assert.equal(invalidStorefrontSelection(url(page+'?variant=42')),true);
 }
 assert.ok(storefrontComparisonPath(url(weekday)));
 assert.notEqual(storefrontComparisonPath(url(weekday)),storefrontComparisonPath(url(weekday.replace('1256964016','1256964002'))));
 assert.equal(storefrontComparisonPath(url(shortWeekday)),null);
 assert.equal(storefrontComparisonPath(url(weekday+'?color=black')),null);
 assert.equal(hint(weekday.replace('weekday.com','weekday.com.example.org')),null);
 assert.equal(hint('https://www.weekday.com/en-eu/men/t-shirts-and-tops/long-sleeve/'),null);
});
test('ECCO Soft 7 keeps exact style and selected colour path without guessing a shade',()=>{
 for(const page of [ecco,ecco.replace('61623','12038'),ecco.replace('430003/61623','430364/21001')]){
  assert.deepEqual(hint(page),{slug:'ECCO Soft 7',brand:'ECCO',category:'Shoes',opaqueColour:true,articleEvidence:true});
  assert.equal(invalidStorefrontSelection(url(page+'?color=black')),true);
  assert.equal(storefrontComparisonPath(url(page)),null);
 }
 for(const page of [ecco.replace('be.ecco.com','nl.ecco.com'),ecco.replace('ecco-soft-7','accessory'),ecco.replace('/61623',''),ecco.replace('be.ecco.com','be.ecco.com.example.org'),'https://be.ecco.com/collecties/soft-7'])assert.equal(hint(page),null);
});
test('No non-product, unsafe, or spoofed URL is recognised',()=>{
 for(const page of ['https://www.weekday.com/en-eu/p/men/shirts/account/charlie-shirt-white-003/','https://www.weekday.com/en-eu/p/men/shirts/short-sleeve/gift-card-shirt-003/','https://www.weekday.com/en-eu/p/men/shirts/short-sleeve/charlie%2fshirt-white-003/','https://www.massimodutti.com/be/contact-l00773172','https://be.ecco.com/product/ecco-soft-7/430003/61623/extra'])assert.equal(hint(page),null,page);
});
