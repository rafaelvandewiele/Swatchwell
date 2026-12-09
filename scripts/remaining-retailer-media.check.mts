import {followupFullSize,followupMediaHost,followupPageAsset,followupPhotoLabel} from "../supabase/functions/import-wardrobe-product/retailer-media-followup.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {columbiaStyle,columbiaSelection,columbiaSizeNavigation} from "../supabase/functions/import-wardrobe-product/columbia-selection.ts";
import {columbiaSelection as clientSelection,columbiaSizeNavigation as clientSize} from "../packages/shared/src/columbia-selection.ts";
import {kiabiProduct,clarksArticle,remainingMediaPath,remainingMediaAsset,remainingPageAsset,remainingPhotoLabel} from "../supabase/functions/import-wardrobe-product/remaining-retailer-media.ts";
const jacket="https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013";
const small="https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=806&w=768";
const shirt="https://www.kiabi.be/nl/wit-recht-overhemd-wit_P622608C622609";
const shirtPhoto="https://static.kiabi.be/images/wit-recht-overhemd-wit-xe383_2_hd1.jpg?width=800";
const shoe="https://www.clarks.com/en-be/desert-boot/26188312-p";
const shoePhoto="https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088";
test("Columbia: selectors must bind to the exact Belgian style; client and server agree",()=>{
  const page=new URL(jacket);
  assert.equal(columbiaStyle(page),"2071215");
  for(const [fn,size] of [[columbiaSelection,columbiaSizeNavigation],[clientSelection,clientSize]] as const){
    assert.deepEqual(fn(page),{style:"2071215",colour:"013"});
    assert.deepEqual(fn(new URL(jacket.split("?")[0])),{style:"2071215",colour:null});
    const sized=new URL(jacket+"&dwvar_2071215_size=M&utm_source=test");
    assert.deepEqual(fn(sized),{style:"2071215",colour:"013"});
    assert.equal(size(sized,"dwvar_2071215_size"),true);
    for(const url of [jacket.replace("dwvar_2071215","dwvar_2189971"),jacket+"&dwvar_2071215_color=379",jacket.replace("=013","=13"),jacket+"&color=red",jacket+"&dwvar_2071215_size=M&dwvar_2071215_size=L",jacket.split("?")[0]+"?dwvar_2071215_size=M",jacket+"&dwvar_2071215_size=unknown",jacket.replace("columbiasportswear.be","columbiasportswear.be.example.org")])assert.equal(fn(new URL(url)),null,url);
  }
});
test("Columbia: exact colour and view, no small photo or arbitrary transform",()=>{
  const page=new URL(jacket),asset=remainingPageAsset(new URL(small),page)!;
  assert.equal(asset.article,"2071215_013");assert.equal(asset.thumbnail,true);
  // Synthetic larger proportional published rendition, never constructed by production code.
  const large=small.replace("h=806&w=768","h=1612&w=1536");
  assert.equal(remainingPageAsset(new URL(large),page)?.key,asset.key);
  assert.equal(remainingPageAsset(new URL(large),page)?.thumbnail,false);
  assert.notEqual(remainingMediaAsset(new URL(large.replace("h=1612","h=1500")))?.key,asset.key);
  assert.equal(remainingPageAsset(new URL(large.replace("_013_","_379_")),page),null);
  assert.equal(remainingPageAsset(new URL(large),new URL(jacket.split("?")[0])),null);
  assert.notEqual(remainingPageAsset(new URL(large.replace("_f_","_b_")),page)?.key,asset.key);
  for(const url of [small+"&w=999",small+"&crop=true",small.replace("fmt=auto","fmt=png"),small.replace("w=768","w=9000"),small.replace("/columbia/","/other/"),small.replace("2071215_013_f_om","imageNotFound")])assert.equal(remainingMediaAsset(new URL(url)),null,url);
});
test("Kiabi: retain full P/C product identity and only exact slug media for metadata-anchored candidates",()=>{
  const page=new URL(shirt),photo=new URL(shirtPhoto);
  assert.deepEqual(kiabiProduct(page),{article:"P622608C622609",slug:"wit-recht-overhemd-wit"});
  assert.equal(kiabiProduct(new URL("https://www.kiabi.be/nl/katoenen-herenoverhemd-met-lange-mouwen-biege_P1056932C1056939"))?.article,"P1056932C1056939");
  assert.equal(remainingPageAsset(photo,page)?.article,"XE383");
  assert.equal(remainingPageAsset(new URL(shirtPhoto.replace("width=800","width=160")),page)?.thumbnail,true);
  assert.equal(remainingPageAsset(new URL(shirtPhoto.replace("overhemd-wit","overhemd-zwart")),page),null);
  assert.notEqual(remainingMediaAsset(new URL(shirtPhoto.replace("_hd1","_hd2")))?.key,remainingMediaAsset(photo)?.key);
  for(const url of [shirtPhoto+"&width=900",shirtPhoto+"&token=secret",shirtPhoto.replace("width=800","width=0"),shirtPhoto.replace("/images/","/other/"),shirtPhoto.replace("static.kiabi.be","static.kiabi.be.evil.example")])assert.equal(remainingMediaAsset(new URL(url)),null,url);
  assert.equal(kiabiProduct(new URL("https://www.kiabi.be/nl/overhemden-heren_200772")),null);
});
test("Clarks: retain article, width code and view; isolate tenants and rank audited packshot",()=>{
  const page=new URL(shoe),photo=new URL(shoePhoto),asset=remainingPageAsset(photo,page)!;
  assert.equal(clarksArticle(page),"26188312");assert.equal(asset.article,"26188312");assert.equal(asset.thumbnail,false);
  assert.equal(remainingPhotoLabel(photo,page),"product only front view");
  assert.equal(remainingPhotoLabel(new URL(shoePhoto.replace("GW_4","GW_3")),page),"sole detail photo");
  assert.equal(remainingPhotoLabel(new URL(shoePhoto.replace("GW_4","GW_1")),page),"product only side view");
  assert.equal(remainingPhotoLabel(new URL(shoePhoto.replace("26188312","26188309")),new URL(shoe.replace("26188312","26188309"))),"");
  assert.equal(remainingPageAsset(new URL(shoePhoto.replace("26188312","26188309")),page),null);
  assert.notEqual(remainingPageAsset(new URL(shoePhoto.replace("GW_4","DW_4")),page)?.key,asset.key);
  assert.equal(remainingMediaAsset(new URL(shoePhoto.replace("w=2088","w=500")))?.thumbnail,true);
  for(const url of [shoePhoto+"&w=2088",shoePhoto.replace("qlt=75","qlt=10"),shoePhoto.replace("img404=imageNotFound","img404=other"),shoePhoto.replace("/i/clarks/","/i/primark/"),shoePhoto.replace("26188312_GW_4","imageNotFound"),shoePhoto+"#other"])assert.equal(remainingMediaAsset(new URL(url)),null,url);
  assert.equal(remainingMediaPath(new URL("https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01")),false);
  assert.equal(remainingMediaPath(new URL("https://cdn.media.amplience.net/i/primark/991183046804_05")),false);
});

test("follow-up gallery uses the same dimensions and tenant checks",()=>{
  assert.equal(followupMediaHost(new URL(small)),true);
  assert.equal(followupFullSize(followupPageAsset(new URL(small),new URL(jacket))!),false);
  assert.equal(followupFullSize(followupPageAsset(new URL(shirtPhoto),new URL(shirt))!),true);
  assert.equal(followupFullSize(followupPageAsset(new URL(shoePhoto),new URL(shoe))!),true);
  assert.equal(followupPhotoLabel(new URL(shoePhoto),new URL(shoe)),"product only front view");
  assert.equal(followupMediaHost(new URL("https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01")),false);
  assert.equal(followupPageAsset(new URL(shoePhoto),new URL(shirt)),null);
});
