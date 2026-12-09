import assert from "node:assert/strict";
import {test} from "node:test";
import {mayerlineProductCode,mayerlineImageAsset,mayerlinePhotoSource,mayerlineRedundantColour} from '../supabase/functions/import-wardrobe-product/mayerline-photo.ts';
import {completeShopifyVariantList,shopifyGalleryScope,shopifySizeOnlyOption} from '../supabase/functions/import-wardrobe-product/shopify-variant-policy.ts';
import {footLockerAsset,footLockerRenditionResolution} from '../supabase/functions/import-wardrobe-product/footlocker-photo.ts';
import {zalandoPhotoHint,zalandoPhotoAsset,zalandoMediaPath,weFashionProductPath,hemaProductPath,lolaLizaProductPath,converseListingPath,converseProductSku,converseCatalogPath,conversePhotoSource,converseAuditedPhotoLabel,onlyProductArticle,onlyCdnAsset,onlyPagePhotoAsset,onlyProvenPhotoKeys,nameitLegacyProductPath,bershkaProductPath,marcopoloProductPath} from '../supabase/functions/import-wardrobe-product/retailer-pdp-evidence.ts';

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

test("ONLY same published version and scoped product paths",()=>{
  const page=new URL("https://www.only.com/nl-be/product/15401078_127_1378573/regular-fit-overhemd-kraag-verlaagde-schoudernaden-overhemd");
  const large="https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700";
  const thumbnail=large.replace("mainImage","slideShowThumbnail").replace("quality=90","quality=80").replace("width=700","width=160");
  const other=large.replace("/5310018/","/5310019/");
  const changed=large.replace("7e9b4073497c3d59a59d5c95a63422b8","f433cc6da132ca1a12c38c6e58208eef");
  assert.equal(onlyProductArticle(page),"15401078");
  assert.equal(onlyCdnAsset(new URL(thumbnail))?.width,160);
  assert.equal(onlyCdnAsset(new URL(large))?.width,700);
  assert.equal(onlyPagePhotoAsset(new URL(thumbnail),page)?.key,onlyPagePhotoAsset(new URL(large),page)?.key);
  assert.notEqual(onlyPagePhotoAsset(new URL(changed),page)?.key,onlyPagePhotoAsset(new URL(large),page)?.key);
  assert.notEqual(onlyPagePhotoAsset(new URL(other),page)?.key,onlyPagePhotoAsset(new URL(large),page)?.key);
  assert.equal(onlyProvenPhotoKeys([large,thumbnail],page).size,1);
  assert.equal(onlyProvenPhotoKeys([large,other],page).size,0);
  assert.equal(onlyProvenPhotoKeys([large,changed],page).size,2);
  assert.equal(onlyPagePhotoAsset(new URL(large.replace("/15401078/","/15401079/")),page),null);
  assert.equal(onlyPagePhotoAsset(new URL(large),new URL(page.href+"?color=blue")),null);
  assert.equal(onlyPagePhotoAsset(new URL(large),new URL(page.href+"?utm_source=test"))?.width,700);
  for(const value of [large+"&layer=1",large+"&width=1200",large.replace("width=700","width=9999"),large.replace("width=700","width=0"),
    large.replace("quality=90","quality=20"),large.replace("mainImage","unknown"),large.replace("%23f5f5f5","%23ffffff"),
    large.replace("format=auto","format=svg"),large.replace("images.only.com","images.only.com.example.org"),large.replace("/002/","/detail/"),large+"#photo",large.replace("https:","http:")]){
    assert.equal(onlyCdnAsset(new URL(value)),null);
  }
  const paths=[
    [nameitLegacyProductPath,"https://www.nameit.com/nl-be/ni-kids-all-tops/ni-kids-all-tops-shirts/hemden/oxford-overhemd-13218953_Campanula_1183899.html"],
    [nameitLegacyProductPath,"https://www.nameit.com/nl-be/ni-campaigns/ni-campaign-approved-by-kids/approved-by-kids/oxford-overhemd-13218953_BrightWhite.html"],
    [bershkaProductPath,"https://www.bershka.com/be/nl/overhemd-met-lange-mouw-en-ruitenprint-c0p251466584.html"],
    [marcopoloProductPath,"https://www.marc-o-polo.com/nl-be/p/oxford-overhemd-regular-gemaakt-van-gestreept-biologisch-katoen-5000009436_4440"],
  ] as const;
  for(const [check,url] of paths){
    assert.equal(check(new URL(url)),true);
    assert.equal(check(new URL(url.replace("www.","www.example.org."))),false);
    assert.equal(check(new URL(url.replace(/\/[^/]+$/,"/category"))),false);
  }
});

test("Converse exact product and original photo routes; LolaLiza product IDs",()=>{
  const page=new URL("https://www.converse.com/fr/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html");
  const photo=new URL("https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg?strip=false&sw=964");
  const original=photo.origin+photo.pathname.replace("/dw/image/v2/BJJF_PRD","");
  assert.equal(converseProductSku(page),"M7652C");
  assert.equal(converseProductSku(new URL("https://www.converse.com/shop/p/chuck-taylor-all-star-canvas-unisex-low-top-shoe/M9166_030.html")),"M9166");
  assert.equal(converseProductSku(new URL("https://www.converse.com/be/nl/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html")),"M7652C");
  assert.equal(converseListingPath(new URL("https://www.converse.com/fr/products/femme/sneakers-femme/converse-hautes-femme")),true);
  assert.equal(converseListingPath(new URL("https://www.converse.com/be/nl/products/alles/iconen/alle-klassieke-chucks")),true);
  assert.equal(converseListingPath(page),false);
  assert.equal(converseCatalogPath(photo),true);
  assert.equal(conversePhotoSource(photo,page)?.href,original);
  assert.equal(conversePhotoSource(new URL(original),page)?.href,original);
  assert.equal(conversePhotoSource(photo,new URL(page.href+"?utm_source=fixture"))?.href,original);
  for(const bad of [photo.href.replace("M7652C_A","M9166_A"),photo.href.replace("a_107/","f_107/"),photo.href.replace("a_107/","a_108/"),photo.href+"&sw=1200",photo.href+"&crop=center",photo.href.replace("strip=false","strip=true"),photo.href.replace("sw=964","sw=0"),photo.href.replace("sw=964","sw=5761"),photo.href.replace("Sites-cnv-master-catalog-we","Sites-other"),photo.href.replace("www.converse.com","www.converse.com.example.org"),original+"?sw=1200"]){
    assert.equal(conversePhotoSource(new URL(bad),page),null);
  }
  for(const query of ["?color=black","?dwvar_M7652C_color=black","?unknown=1"])assert.equal(conversePhotoSource(photo,new URL(page.href+query)),null);
  assert.equal(converseAuditedPhotoLabel(photo,page),"product only side view");
  assert.equal(converseAuditedPhotoLabel(new URL(original.replace("dw0e0d9210","dw1e0d9210")),page),"");
  assert.equal(converseAuditedPhotoLabel(new URL("https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw6c727d8e/images/f_08/M7652C_F_08X1.jpg?strip=false&sw=406"),page),"product only rear view");
  for(const path of ["wrap-over_blouse-05702694.html","blouse_met_kant-optical_white-1115585.html","luchtige_blouse_met_fonkelende_details-black-05703333_1119.html"])assert.equal(lolaLizaProductPath(new URL("https://www.lolaliza.com/be-nl/"+path)),true);
  for(const path of ["vetements/blouses_et_chemisiers/blouses/11056","search","high_waist_straight_7%252F8_jeans-dark_blue-22000675_0501.html","blouse-123.html"])assert.equal(lolaLizaProductPath(new URL("https://www.lolaliza.com/be-nl/"+path)),false);
  assert.equal(lolaLizaProductPath(new URL("https://lolaliza.com.example.org/be-nl/wrap-over_blouse-05702694.html")),false);
});

test("WE Fashion and HEMA: exact Belgian article routes, not listings",()=>{
  const checks=[
    [weFashionProductPath,"https://www.wefashion.com/nl_BE/we-fashion-heren-slim-fit-overhemd-met-structuur-44942793_0100.html"],
    [weFashionProductPath,"https://www.wefashion.com/nl_BE/we-fashion-heren-regular-fit-overhemd-99692148_0907.html"],
    [hemaProductPath,"https://www.hema.com/nl-be/baby/babykleding/baby-truien-gilets/babytrui-noors-33048681.html"],
  ] as const;
  for(const [check,href] of checks){
    assert.equal(check(new URL(href)),true);
    assert.equal(check(new URL(href.replace("https:","http:"))),false);
    assert.equal(check(new URL(href.replace("www.","www.example.org."))),false);
    assert.equal(check(new URL(href.replace(/\/[^/]+$/,"/category.html"))),false);
    assert.equal(check(new URL(href.replace(".html","%2fother.html"))),false);
  }
  assert.equal(weFashionProductPath(new URL("https://www.wefashion.com/nl_BE/shirt-44942793.html")),false);
  assert.equal(hemaProductPath(new URL("https://www.hema.com/nl-be/search/shirt-33048681.html")),false);
});

test("Zalando: opaque media identity retains filter and only ignores a valid imwidth",()=>{
  const base="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg";
  assert.equal(zalandoMediaPath(new URL(base)),true);
  assert.equal(zalandoPhotoAsset(new URL(base))?.width,null);
  assert.equal(zalandoPhotoAsset(new URL(base+"?imwidth=200"))?.width,200);
  assert.equal(zalandoPhotoAsset(new URL(base+"?imwidth=1800"))?.key,base);
  assert.equal(zalandoPhotoAsset(new URL(base+"?filter=packshot&imwidth=1800"))?.key,base+"?filter=packshot");
  assert.notEqual(zalandoPhotoAsset(new URL(base+"?imwidth=1800&filter=packshot"))?.key,zalandoPhotoAsset(new URL(base+"?imwidth=1800"))?.key);
  for(const query of ["?imwidth=0","?imwidth=0600","?imwidth=5761","?imwidth=800&imwidth=1200","?imwidth=6e2","?imwidth=1200&crop=center","?filter=unknown","?filter=packshot&filter=packshot","?imwidth=1200&token=secret"]){
    assert.equal(zalandoPhotoAsset(new URL(base+query)),null);
  }
  for(const bad of [base.replace("img01.","img06."),base.replace("ztat.net","ztat.net.example.org"),base.replace("https:","http:"),base.replace("spp-media-p1","spp-media-p2"),base+"#photo",base.replace(".jpg",".svg")])assert.equal(zalandoPhotoAsset(new URL(bad)),null);
  assert.notEqual(zalandoPhotoAsset(new URL(base))?.key,zalandoPhotoAsset(new URL(base.replace("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","cccccccccccccccccccccccccccccccc")))?.key);
});

test("Zalando: the published packshot hint does not add an image or change identity",()=>{
  const photo="https://img01.ztat.net/article/spp-media-p1/6cd9bc992f844c51a0b074ad104c536b/ad01ba08191c429d995cf1af1946cb74.jpg";
  const published=new URL(photo+"?filter=packshot&imwidth=156");
  assert.equal(zalandoPhotoHint(published),"packshot");
  assert.equal(zalandoPhotoAsset(published)?.width,156);
  assert.equal(zalandoPhotoHint(new URL(photo+"?imwidth=156")),"");
  assert.equal(zalandoPhotoHint(new URL(photo+"?filter=packshot&imwidth=156&crop=center")),"");
  assert.equal(zalandoPhotoHint(new URL(published.href.replace("ztat.net","ztat.net.example.org"))),"");
});
