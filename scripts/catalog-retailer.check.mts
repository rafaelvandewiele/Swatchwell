import {followupMediaHost,followupPageAsset,followupFullSize,followupPhotoLabel} from "../supabase/functions/import-wardrobe-product/retailer-media-followup.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {primarkArticle,justbrandsShirtArticle,catalogProductRoute,primarkMediaPath,primarkMediaAsset,primarkPageAsset,primarkPhotoLabel} from "../supabase/functions/import-wardrobe-product/catalog-retailer.ts";
const white=new URL("https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-wit-991183046002");
const black=new URL("https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-zwart-991183046804");
const photo="https://cdn.media.amplience.net/i/primark/991183046804_05";
const routeExamples=[white.href,black.href,"https://www.reserved.com/be/nl/slim-fit-katoenen-overhemd-2-568ht-00x","https://www.reserved.com/be/nl/super-slim-fit-katoenen-overhemd-219bk-00x","https://www.calvinklein.be/oxford-katoenen-button-down-overhemd-lv140em1255ma","https://www.calvinklein.be/oxford-katoenen-button-down-overhemd-lv140em125pf0","https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=003&pelement=513011626"];
test("four Belgian storefronts: exact product shapes, no listing or fake host",()=>{
  assert.equal(primarkArticle(white),"991183046002");assert.equal(primarkArticle(black),"991183046804");
  for(const u of routeExamples){assert.equal(catalogProductRoute(new URL(u)),true,u);const bad=new URL(u);bad.hostname+=".example.org";assert.equal(catalogProductRoute(bad),false);bad.hostname=new URL(u).hostname;bad.hash="other";assert.equal(catalogProductRoute(bad),false);}
  for(const u of ["https://www.primark.com/nl-be/c/mannen/kleding/overhemden","https://www.reserved.com/be/nl/heren/overhemdblouses/bekijk-alles","https://www.calvinklein.be/overhemden-heren","https://www.stradivarius.com/be/v/overhemden-en-blouses",white.href+"/related",white.href.replace("nl-be","en-gb"),white.href.replace("https:","http:"),white.href.replace("www.primark.com","www.primark.com:444")])assert.equal(catalogProductRoute(new URL(u)),false,u);
});
test("Primark exact tenant, article and view are required for an image",()=>{
  const a=primarkPageAsset(new URL(photo),black)!;assert.equal(a.article,"991183046804");assert.equal(a.view,"05");assert.equal(a.key,photo);
  assert.equal(primarkPageAsset(new URL(photo),white),null);
  assert.notEqual(primarkPageAsset(new URL(photo.replace("_05","_01")),black)?.key,a.key);
  for(const u of [photo+"?w=1000",photo+"#other",photo+"/extra",photo.replace("_05","_swatch"),photo.replace("primark/","carhartt_wip/"),photo.replace("cdn.media.amplience.net","cdn.media.amplience.net.example.org"),photo.replace("https:","http:")])assert.equal(primarkMediaAsset(new URL(u)),null,u);
  assert.equal(primarkMediaPath(new URL("https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01")),false);
});
test("Primark packshot preference is restricted to the individually observed photos",()=>{
  assert.equal(primarkPhotoLabel(new URL(photo),black),"product only front view");
  assert.equal(primarkPhotoLabel(new URL(photo),white),"");
  const w=photo.replace("991183046804","991183046002");
  assert.equal(primarkPhotoLabel(new URL(w),white),"");
  assert.equal(primarkPhotoLabel(new URL(w.replace("_05","_01")),white),"on model front view");
  assert.equal(primarkPhotoLabel(new URL(w.replace("_05","_03")),white),"on model side view");
  assert.equal(primarkPhotoLabel(new URL(w.replace("_05","_06")),white),"detail photo");
  assert.equal(primarkPhotoLabel(new URL(photo.replace("_05","_06")),black),"");
});

test("Primark uses existing full-size and view policy without capturing the Carhartt tenant",()=>{
  const u=new URL(photo),other=new URL("https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01");
  assert.equal(followupMediaHost(u),true);
  assert.equal(followupMediaHost(other),false);
  assert.equal(followupFullSize(followupPageAsset(u,black)!),true);
  assert.equal(followupPhotoLabel(u,black),"product only front view");
  assert.equal(followupPageAsset(u,white),null);
  assert.equal(followupPageAsset(other,black),null);
});


test("Just Brands storefronts retain distinct brand and complete shirt colour codes",()=>{
  const iron="https://castiron.pme-legend.com/nl/nl/overhemd-van-twill-jersey-black-zwart-csi00940-999";
  const vanguard="https://vanguard.pme-legend.com/be/nl/overhemd-met-korte-mouwen-en-ingeweven-streeppatroon-aqua-gray-grijs-vsis2605284-9089";
  assert.equal(justbrandsShirtArticle(new URL(iron)),"CSI00940-999");
  assert.equal(justbrandsShirtArticle(new URL(vanguard)),"VSIS2605284-9089");
  for(const u of [iron,vanguard])assert.equal(catalogProductRoute(new URL(u)),true,u);
  assert.notEqual(justbrandsShirtArticle(new URL(iron.replace("-999","-9076"))),justbrandsShirtArticle(new URL(iron)));
  for(const u of [iron.replace("castiron.pme-legend.com","vanguard.pme-legend.com"),vanguard.replace("vanguard.pme-legend.com","castiron.pme-legend.com"),iron.replace("castiron.pme-legend.com","www.pme-legend.com"),iron.replace("castiron.pme-legend.com","castiron.pme-legend.com.example.org"),iron.replace("https://","http://"),iron.replace(".com/",".com:444/"),iron+"#other",iron+"/related",iron.replace("-999",""),"https://castiron.pme-legend.com/nl/nl/overhemden","https://vanguard.pme-legend.com/be/nl/overhemden"]){
    assert.equal(justbrandsShirtArticle(new URL(u)),null,u);
    assert.equal(catalogProductRoute(new URL(u)),false,u);
  }
});
