import {test} from "node:test";
import assert from "node:assert/strict";
import {hackettStyle,hackettSelection,brooksArticle,sarenzaArticle,finalCatalogRoute,finalMediaPath,finalMediaAsset,finalPageAsset,finalPhotoLabel,finalMediaRetailer,innoProductId,innoEditorialMedia} from "../supabase/functions/import-wardrobe-product/final-retailer.ts";
import {followupFullSize,followupMediaHost,followupPageAsset,followupPhotoLabel} from "../supabase/functions/import-wardrobe-product/retailer-media-followup.ts";
const hackett="https://www.hackett.com/eu/en_be/pd/tailored-fit-washed-oxford-shirt-HM309361513.html";
const striped="https://www.hackett.com/eu/en_be/pd/classic-fit-striped-oxford-shirt-HM3010909.html?color=584";
const hphoto="https://images.hackett.com/dw/image/v2/BLRQ_PRD/on/demandware.static/-/Sites-hkt-master-catalog/default/dw5919a9b7/images/hi-res/HM309361_513_01_MO.jpg?q=60&sw=600";
const brooks="https://www.brooksbrothers.eu/en-nl/men/clothing/casual-shirts/regular-fit-oxford-non-iron-button-down-shirt-light-blue-1000095299US100199963.html";
const front="https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg?sh=516&sm=fit&sw=375";
const model="https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw20c84e9d/images/zoom/1000095299US_100199963_0.jpg?sh=516&sm=fit&sw=375";
const sarenza="https://www.sarenza.com/be/nl/lage-sneakers-mr530-wit/PCID_596890.html";
const sphoto="https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg";
test("Hackett: exact path or explicitly selected colour, not an ambiguous or conflicting selector",()=>{
  assert.deepEqual(hackettStyle(new URL(hackett)),{style:"HM309361",embedded:"513"});
  assert.deepEqual(hackettSelection(new URL(hackett)),{style:"HM309361",colour:"513"});
  assert.deepEqual(hackettSelection(new URL(striped)),{style:"HM3010909",colour:"584"});
  assert.deepEqual(hackettSelection(new URL(striped.split("?")[0])),{style:"HM3010909",colour:null});
  assert.deepEqual(hackettSelection(new URL(hackett+"?color=513&utm_source=test")),{style:"HM309361",colour:"513"});
  for(const u of [hackett+"?color=800",hackett+"?color=513&color=513",hackett+"?variant=42",striped+"&size=M",striped.replace("584","58"),hackett.replace("hackett.com","hackett.com.example.org"),hackett+"#other"])assert.equal(hackettSelection(new URL(u)),null,u);
  assert.equal(finalPageAsset(new URL(hphoto),new URL(hackett))?.article,"HM309361513");
  assert.equal(finalPageAsset(new URL(hphoto),new URL(hackett.replace("513.html","800.html"))),null);
  assert.equal(finalPageAsset(new URL(hphoto),new URL(hackett.replace("513.html",".html"))),null);
  assert.equal(finalPageAsset(new URL(hphoto),new URL(hackett+"?color=800")),null);
  assert.equal(finalPhotoLabel(new URL(hphoto),new URL(hackett)),"");
});
test("Scoped Hackett media retains exact file identity and never permits arbitrary transforms",()=>{
  const a=finalMediaAsset(new URL(hphoto))!;
  assert.equal(a.width,600);assert.equal(a.thumbnail,false);
  assert.equal(finalMediaAsset(new URL(hphoto.replace("sw=600","sw=375")))?.thumbnail,true);
  assert.equal(finalMediaAsset(new URL(hphoto.replace("sw=600","sw=1200")))?.key,a.key);
  assert.notEqual(finalMediaAsset(new URL(hphoto.replace("dw5919a9b7","dw5919a9b8")))?.key,a.key);
  for(const u of [hphoto+"&sw=600",hphoto+"&crop=true",hphoto.replace("q=60","q=1"),hphoto.replace("sw=600","sw=9999"),hphoto.replace("Sites-hkt-master-catalog","Sites-other"),hphoto.replace("01_MO","01_SW"),hphoto+"#other"])assert.equal(finalMediaAsset(new URL(u)),null,u);
});
test("Brooks Brothers EU exact colour and published image identity; small front photo remains ineligible",()=>{
  const page=new URL(brooks),a=finalPageAsset(new URL(front),page)!;
  assert.equal(brooksArticle(page),"1000095299US100199963");assert.equal(a.article,"1000095299US100199963");assert.equal(a.thumbnail,true);
  assert.equal(followupFullSize(a),false);assert.equal(finalPhotoLabel(new URL(front),page),"product only front view");
  assert.equal(finalPhotoLabel(new URL(model),page),"on model front view");
  assert.equal(finalPageAsset(new URL(front),new URL(brooks+"?color=white")),null);
  assert.equal(finalPageAsset(new URL(front),new URL(brooks+"?utm_source=test"))?.key,a.key);
  assert.equal(finalPhotoLabel(new URL(front.replace("dw29e6fc7a","dw29e6fc7b")),page),"");
  // Synthetic larger fit rendition only; the public evidence was 375x516.
  const large=front.replace("sh=516","sh=1032").replace("sw=375","sw=750");
  assert.equal(finalPageAsset(new URL(large),page)?.key,a.key);assert.equal(followupFullSize(finalPageAsset(new URL(large),page)!),true);
  for(const u of [front.replace("100199963","100199977"),front.replace("1000095299US","1000095303US")])assert.equal(finalPageAsset(new URL(u),page),null,u);
  for(const u of [front.replace("sm=fit","sm=crop"),front+"&sh=500",front.replace("/images/zoom/","/images/swatch/"),front.replace("Sites-42","Sites-43"),front.replace("brooksbrothers.eu","brooksbrothers.eu.example.org")])assert.equal(finalMediaAsset(new URL(u)),null,u);
});
test("Sarenza: exact colour PCID, repeated product folder and individually observed view",()=>{
  const page=new URL(sarenza),a=finalPageAsset(new URL(sphoto),page)!;
  assert.equal(sarenzaArticle(page),"596890");assert.equal(a.article,"596890");assert.equal(a.key,sphoto);
  assert.equal(finalPhotoLabel(new URL(sphoto),page),"product only front view (angled)");
  assert.equal(finalPhotoLabel(new URL(sphoto.replace("_09.jpg","_03.jpg")),page),"");
  assert.equal(finalPageAsset(new URL(sphoto.replace("_596890_","_596891_")),page),null);
  assert.equal(finalPageAsset(new URL(sphoto),new URL(sarenza.replace("596890","309957001"))),null);
  assert.equal(finalPageAsset(new URL(sphoto),new URL(sarenza+"?variant=42")),null);
  assert.equal(finalPageAsset(new URL(sphoto),new URL(sarenza+"?utm_source=test"))?.key,a.key);
  for(const u of [sphoto.replace("/0000226179/","/0000226180/"),sphoto.replace("_09.jpg","_swatch.jpg"),sphoto+"?width=2000",sphoto+"#other",sphoto.replace("cdn.sarenza.cloud","cdn.sarenza.cloud.example.org")])assert.equal(finalMediaAsset(new URL(u)),null,u);
  assert.equal(followupMediaHost(new URL(sphoto)),true);assert.equal(followupPageAsset(new URL(sphoto),page)?.key,a.key);assert.equal(followupPhotoLabel(new URL(sphoto),page),"product only front view (angled)");
});
test("Official catalogue shapes and image hosts remain restricted to their respective storefronts",()=>{
  const sinsay="https://www.sinsay.com/de/de/skinny-jeans-in-washout-optik-263hr-59j",peek="https://www.peek-cloppenburg.de/de/p/eterna-regular-fit-modern-fit-businesshemd-aus-oxford-bleu-4431358";
  for(const url of [hackett,striped,brooks,sarenza,sinsay,peek]){
    const parsed=new URL(url);assert.equal(finalCatalogRoute(parsed),true,url);parsed.hostname+=".example.org";assert.equal(finalCatalogRoute(parsed),false,url);
  }
  for(const url of ["https://www.sinsay.com/de/de/damen/kleidung","https://www.peek-cloppenburg.be/nl/myaccount/login","https://www.sarenza.com/be/nl/dames/schoenen/sneakers-136/",brooks.replace("en-nl","en-us"),hackett.replace("/pd/","/account/"),sarenza.replace("PCID_596890","PCID_5")])assert.equal(finalCatalogRoute(new URL(url)),false,url);
  for(const [url,retailer] of [[hphoto,"hackett"],[front,"brooksbrothers"],[sphoto,"sarenza"]] as const){assert.equal(finalMediaPath(new URL(url)),true);assert.equal(finalMediaRetailer(new URL(url)),retailer);}
  assert.equal(finalMediaPath(new URL(brooks)),false);
  assert.equal(finalMediaRetailer(new URL("https://cdn.media.amplience.net/i/primark/991183046804_05")),null);
});


test("INNO: exact product UUID, distinct from category, account and editorial image routes",()=>{
  const shirt="https://www.inno.be/nl/print-stretch-overhemd/f4bd5dda-5333-4169-8a95-2e4d65d38f64.html";
  const jersey="https://www.inno.be/nl/jersey-shirt/476bde23-c3e0-4412-81c8-85b1dc971d79.html";
  assert.equal(innoProductId(new URL(shirt)),"f4bd5dda-5333-4169-8a95-2e4d65d38f64");
  assert.equal(innoProductId(new URL(jersey)),"476bde23-c3e0-4412-81c8-85b1dc971d79");
  assert.equal(finalCatalogRoute(new URL(shirt)),true);
  assert.notEqual(innoProductId(new URL(shirt)),innoProductId(new URL(jersey)));
  for(const u of ["https://www.inno.be/nl/merken/noexcess/search","https://www.inno.be/nl/men-home.html","https://www.inno.be/nl/404",shirt.replace("inno.be","inno.be.example.org"),shirt.replace("f4bd5dda","f4bd5dd"),shirt+"#other",shirt+"/related",shirt.replace("https:","http:"),shirt.replace(".be/",".be:444/")])assert.equal(innoProductId(new URL(u)),null,u);
  const editorial="https://www.inno.be/dw/image/v2/BFHR_PRD/on/demandware.static/-/Library-Sites-Shared-Library-Inno/default/dw9489ebd7/2026/October%202026/Men/brand%20box6%20(2).jpg";
  assert.equal(innoEditorialMedia(new URL(editorial)),true);
  assert.equal(innoEditorialMedia(new URL(editorial.replace("inno.be","inno.be.example.org"))),false);
  assert.equal(innoEditorialMedia(new URL(shirt)),false);
});
