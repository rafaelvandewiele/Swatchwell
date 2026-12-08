import assert from "node:assert/strict";
import {test} from "node:test";
import {mayerlineProductCode,mayerlineImageAsset,mayerlinePhotoSource,mayerlineRedundantColour} from '../supabase/functions/import-wardrobe-product/mayerline-photo.ts';
import {completeShopifyVariantList,shopifyGalleryScope,shopifySizeOnlyOption} from '../supabase/functions/import-wardrobe-product/shopify-variant-policy.ts';
import {footLockerAsset,footLockerRenditionResolution} from '../supabase/functions/import-wardrobe-product/footlocker-photo.ts';

// Dependency-free local tests. Synthetic URLs only; no external requests.
test("Mayerline exact source and colour constraints",()=>{
  const page=new URL('https://www.mayerline.be/nl-be/shop-ameline/onze-collectie/blouses/loose-fit-blouse-met-pofmouw/001736BLD.html');
  const wrapped=new URL('https://media.mayerline.be/ik-seo/may/products/images/001736BLD_70_l/tr%3Adi-%40%40may%40%40products%40%40images%40%40404.jpg%2Cw-300/loose-fit-blouse-met-pofmouw.jpg');
  const original='https://media.mayerline.be/may/products/images/001736BLD_70_l.jpg';
  assert.equal(mayerlineProductCode(page),'001736BLD');
  assert.equal(mayerlinePhotoSource(wrapped,page)?.href,original);
  assert.equal(mayerlinePhotoSource(new URL(original),page)?.href,original);
  assert.equal(mayerlinePhotoSource(new URL(wrapped.href.replace('001736BLD','001736WTM')),page),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?dwvar_001736_color=WTM')),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?dwvar_001736_color=BLD'))?.href,original);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?dwvar_001736_color=BLD&dwvar_001736_color=BLD')),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?variant=123')),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href.replace('001736BLD.html','001736BLD42.html')))?.href,original);
  assert.equal(mayerlineProductCode(new URL(page.href.replace('www.mayerline.be','example.org'))),null);
  assert.equal(mayerlineProductCode(new URL(page.href.replace('/shop-ameline/','/search/'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('w-300','w-300%2Cfo-auto'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('%40%40may','%40%40other'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('/ik-seo/may/','/ik-seo/other/'))),null);
  assert.equal(mayerlineImageAsset(new URL(original+'?width=300')),null);
  assert.equal(mayerlineImageAsset(new URL(original.replace('001736BLD_70_l','404'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('media.mayerline.be','media.mayerline.be.example.org'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('001736BLD_70_l','001736BLD_10_l_model'))),'001736BLD_10_l_model');
});

test("Shopify complete variant identity and gallery scope",()=>{
  function eq(actual:unknown,expected:unknown){assert.equal(actual,expected);}
  for(const value of [undefined,null,[],[{id:1},{id:'2'}],[{id:'18446744073709551615'}],Array.from({length:250},(_,i)=>({id:i+1}))])eq(completeShopifyVariantList(value),true);
  for(const value of [{id:1},[null],[[]],[{}],[{id:0}],[{id:-1}],[{id:1.5}],[{id:Number.MAX_SAFE_INTEGER+1}],[{id:'01'}],[{id:'1e2'}],[{id:'123456789012345678901'}],[{id:1},{id:'1'}],Array.from({length:251},(_,i)=>({id:i+1}))])eq(completeShopifyVariantList(value),false);
  const base={completeVariantList:true,hasSelection:false,resolvedSelection:false,selectedColor:'',declaredColorCount:0,hasColorOption:false,everyVariantHasColor:true};
  eq(shopifyGalleryScope(base),'shared');
  eq(shopifyGalleryScope({...base,completeVariantList:false}),'none');
  eq(shopifyGalleryScope({...base,hasSelection:true}),'none');
  eq(shopifyGalleryScope({...base,hasSelection:true,resolvedSelection:true}),'proven');
  eq(shopifyGalleryScope({...base,hasSelection:true,resolvedSelection:true,declaredColorCount:1,hasColorOption:true,everyVariantHasColor:false}),'proven');
  eq(shopifyGalleryScope({...base,hasSelection:true,resolvedSelection:true,selectedColor:'Blue',declaredColorCount:1,hasColorOption:true}),'shared');
  eq(shopifyGalleryScope({...base,hasSelection:true,resolvedSelection:true,selectedColor:'Blue',declaredColorCount:2,hasColorOption:true}),'proven');
  eq(shopifyGalleryScope({...base,hasSelection:true,resolvedSelection:true,selectedColor:'Blue',declaredColorCount:1,hasColorOption:true,everyVariantHasColor:false}),'proven');
  eq(shopifyGalleryScope({...base,declaredColorCount:2,hasColorOption:true}),'proven');
  eq(shopifyGalleryScope({...base,declaredColorCount:1,hasColorOption:true,everyVariantHasColor:false}),'proven');
  eq(shopifyGalleryScope({...base,completeVariantList:false,hasSelection:true,resolvedSelection:true,selectedColor:'Blue'}),'none');
});

test("Foot Locker exact asset and eligible published resolution",()=>{
  const base='https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha';
  const size=(suffix:string)=>footLockerRenditionResolution(new URL(base+suffix),600,1000);
  const valid=(suffix:string)=>footLockerAsset(new URL(base+suffix));
  assert.equal(valid('&scl=1'),true);
  assert.equal(size('&scl=1'),0);
  assert.equal(size('&wid=500&hei=500'),0);
  assert.equal(size('&wid=800&hei=800'),0);
  assert.equal(size('&wid=599&hei=1500'),0);
  assert.equal(size('&wid=600&hei=1000'),1000);
  assert.equal(size('&wid=1200&hei=1200'),1200);
  assert.equal(size('&wid=1600&hei=1600'),1600);
  assert.equal(size('&wid=800'),800);
  assert.equal(size('&hei=5760'),5760);
  for(const suffix of ['&wid=5761','&wid=1200&wid=1600','&wid=1200&scl=1','&wid=1200&layer=1','&wid=0','&wid=1e3','&wid=-1200','&fmt=jpg']){
    assert.equal(valid(suffix),false);assert.equal(size(suffix),0);
  }
  for(const url of [base.replace('FLDM','FLEU'),base.replace('assets.footlocker.com','assets.footlocker.com.example.org'),base.replace('_01',''),base.replace('https:','http:'),base+'#details']){
    assert.equal(footLockerAsset(new URL(url)),false);assert.equal(footLockerRenditionResolution(new URL(url),600,1000),0);
  }
});

test("Mayerline redundant colour evidence and Shopify size-only option",()=>{
  const page=new URL("https://www.mayerline.be/nl-be/shop-op-categorie/onze-collectie/blouses/blouse-met-strik/006168WTM.html");
  const key="dwvar_006168_color",original="https://media.mayerline.be/may/products/images/006168WTM_70_l.jpg";
  for(const query of ["?"+key+"=WTM","?"+key+"=wtm&utm_source=test","?dwvar_006168WTM_color=WTM"]){
    const selected=new URL(page.href+query);
    assert.equal(mayerlineRedundantColour(selected,selected.searchParams.keys().next().value!),true);
    assert.equal(mayerlinePhotoSource(new URL(original),selected)?.href,original);
  }
  for(const query of ["?"+key+"=BLD","?"+key+"=WTM&"+key+"=WTM","?"+key+"=WTM&variant=2","?dwvar_006169_color=WTM","?color=WTM"]){
    const selected=new URL(page.href+query);
    assert.equal(mayerlineRedundantColour(selected,selected.searchParams.keys().next().value!),false);
    assert.equal(mayerlinePhotoSource(new URL(original),selected),null);
  }
  for(const name of ["Size","Maat","Taille","Größe","Groesse","Taglia","Talla","Tamanho"]){
    assert.equal(shopifySizeOnlyOption([{name,position:1}]),true);
  }
  for(const options of [undefined,[],["Size"],[{name:"Style"}],[{name:"Size / Color"}],[{name:"Size",position:2}],[{name:"Size"},{name:"Color"}]])assert.equal(shopifySizeOnlyOption(options),false);
});
