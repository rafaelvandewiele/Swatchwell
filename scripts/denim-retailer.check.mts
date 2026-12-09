import {test} from "node:test";
import assert from "node:assert/strict";
import {denimArticlePath,denimNavigation,denimMediaAsset,denimPageAsset} from "../supabase/functions/import-wardrobe-product/denim-retailer.ts";
const l=new URL("https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-rinse-112118455.html");
const w=new URL("https://eu.wrangler.com/be-nl/shop/jeans/heren-jeans-per-stijl/texas-regular-straight/texas-straight-high-stretch-jean-in-texas-sky-112386860.html?merchCategory=c030200");
const large="https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop";
const small=large.replace("XXLARGE","SMALL").replace("&fit=crop","");
test("Lee and Wrangler preserve exact retailer, locale and colour article",()=>{
  assert.equal(denimArticlePath(l),"/be-nl/article/112118455");
  assert.equal(denimArticlePath(w),"/be-nl/article/112386860");
  assert.notEqual(denimArticlePath(w),denimArticlePath(new URL(w.href.replace("112386860","112370854"))));
  for(const u of [l.href.replace("eu.lee.com","eu.lee.com.example"),l.href.replace("be-nl","be-fr"),l.href.replace("/heren/","/account/"),l.href.replace("112118455","1121184550"),l.href+"#other",l.href.replace("https:","http:")])assert.equal(denimArticlePath(new URL(u)),null,u);
});
test("Only a single observed merchandising navigation key is ignored",()=>{
  assert.equal(denimNavigation(w,"merchCategory"),true);
  for(const q of ["c010203","slot"])assert.equal(denimNavigation(new URL(l.href+"?merchCategory="+q),"merchCategory"),true);
  for(const q of ["secret","c123","c010203&merchCategory=slot","c010203&merchCategory=c010203",""])assert.equal(denimNavigation(new URL(l.href+"?merchCategory="+q),"merchCategory"),false);
  assert.equal(denimNavigation(new URL(l.href.replace("eu.lee.com","example.com")+"?merchCategory=slot"),"merchCategory"),false);
  assert.equal(denimNavigation(new URL(l.href+"?color=slot"),"color"),false);
});
test("Scene7 presets preserve view identity; small thumbnails and foreign products remain distinct",()=>{
  const a=denimPageAsset(new URL(large),l)!;
  const b=denimPageAsset(new URL(small),l)!;
  assert.equal(a.thumbnail,false);assert.equal(b.thumbnail,true);assert.equal(a.key,b.key);
  assert.notEqual(a.key,denimPageAsset(new URL(large.replace("_1?","_2?")),l)?.key);
  const wp=large.replace("imageseu.lee.com","imageseu.wrangler.com").replace("EULee","EUWrangler").replace("112118455","112386860");
  assert.equal(denimPageAsset(new URL(wp),w)?.article,"112386860");
  assert.equal(denimPageAsset(new URL(large),w),null);
  assert.equal(denimPageAsset(new URL(wp),l),null);
  assert.equal(denimPageAsset(new URL(large.replace("112118455","112118456")),l),null);
  for(const u of [large+"&wid=4000",large+"&fit=crop",large.replace("fit=crop","fit=stretch"),large.replace("XXLARGE","SMALL"),large.replace("EULee","EUWrangler"),large.replace("_1?","_swatch?"),large.split("?")[0],large.replace("imageseu.lee.com","imageseu.lee.com.example"),large+"#other"])assert.equal(denimMediaAsset(new URL(u)),null,u);
});
