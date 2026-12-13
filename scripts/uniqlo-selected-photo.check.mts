import {test} from 'node:test';
import assert from 'node:assert/strict';
import {uniqloPhotoSelection,matchesUniqloPhotoSelection} from '../supabase/functions/import-wardrobe-product/uniqlo-photo.ts';
const page='https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65';
const root='https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/';
const source=root+'eugoods_65_486578_3x4.jpg';
const selection=uniqloPhotoSelection(new URL(page))!;
const accepts=(value:string)=>matchesUniqloPhotoSelection(new URL(value),selection);
test('all documented Belgian languages preserve exact selected colour and size navigation',()=>{
 for(const market of ['be/en','be/nl','be/fr','nl/nl']){
  const url=page.replace('be/en',market)+'&sizeDisplayCode=004&utm_source=fixture';
  assert.deepEqual(uniqloPhotoSelection(new URL(url)),{article:'486578',colour:'65'});
 }
});
test('EU and WesternCommon exact matching item images are eligible for further checks',()=>{
 for(const url of [source,source.replace('/eu/','/WesternCommon/').replace('eugoods_','goods_'),root+'goods_65_model_front.jpg',source+'?width=600',source+'?width=1800'])assert.equal(accepts(url),true,url);
});
test('a generic or unlabelled image cannot become a fallback for a selected colour',()=>{
 for(const url of [root+'packshot_front.jpg',root+'model_front.jpg','https://image.uniqlo.com/example.jpg','https://www.uniqlo.com/fixture.jpg',root+'goods_01_486578_3x4.jpg'])assert.equal(accepts(url),false,url);
});
test('article in directory, colour and any full article in filename must agree',()=>{
 for(const url of [source.replace('/486578/','/486579/'),source.replace('_486578_','_486579_'),source.replace('_65_','_01_'),source.replace('goods_65_','goods_650_'),source.replace('/item/','/swatch/')])assert.equal(accepts(url),false,url);
});
test('unknown or duplicate transformations are not evidence of the selected photo',()=>{
 for(const q of ['?width=600&view=1','?width=600&width=1800','?width=0','?width=9999','?width=abc','?color=01','?crop=center','?variant=42'])assert.equal(accepts(source+q),false,q);
});
test('malformed, spoofed, encoded or unsafe media targets are rejected',()=>{
 for(const url of [source.replace('https://','http://'),source.replace('image.uniqlo.com','image.uniqlo.com.example.org'),source.replace('image.uniqlo.com','x@image.uniqlo.com'),source.replace('image.uniqlo.com','image.uniqlo.com:444'),source+'#view',source.replace('/item/','/item%2f'),source.replace('/eu/','/other/')])assert.equal(accepts(url),false,url);
});
test('duplicate and invalid colour selectors cannot allow any selected image',()=>{
 for(const raw of [page+'&colorDisplayCode=01',page.replace('colorDisplayCode=65','colorDisplayCode=6'),page.replace('colorDisplayCode','ColorDisplayCode'),page+'&variant=42',page+'&sizeDisplayCode=999']){
  const route=uniqloPhotoSelection(new URL(raw));assert.ok(route,raw);assert.equal(route.colour,null,raw);assert.equal(matchesUniqloPhotoSelection(new URL(source),route),false,raw);
 }
});
test('other stores, unselected products and unreviewed route families retain their existing policy',()=>{
 for(const raw of [page.split('?')[0],page.replace('www.uniqlo.com','example.org'),page.replace('be/en','us/en'),'https://www.uniqlo.com/be/en/men?colorDisplayCode=65'])assert.equal(uniqloPhotoSelection(new URL(raw)),null,raw);
});
