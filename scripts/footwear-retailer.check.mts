import {test} from "node:test";
import assert from "node:assert/strict";
import {vansArticle,timberlandArticle,snipesArticle,snipesFootwearArticle,footwearMediaAsset,footwearPageAsset,footwearPhotoLabel} from "../supabase/functions/import-wardrobe-product/footwear-retailer.ts";
import {followupFullSize,followupMediaHost,followupPageAsset,followupPhotoLabel} from "../supabase/functions/import-wardrobe-product/retailer-media-followup.ts";
const vans="https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY28";
const timber="https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061713";
const snipes="https://www.snipes.com/nl-be/p/adidas-originals-samba-og-bruin-103439";
const hero="https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_2500%2Cw_2000/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg";
const display="https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_815%2Ce_unsharp_mask%3A100%2Cw_652/dpr_2.0/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg";
const tile="https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_70%2Ce_unsharp_mask%3A100%2Cw_56/dpr_2.0/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg";
const front="https://assets.timberland.eu/images/t_img/f_auto%2Ch_1300%2Ce_sharpen%3A60%2Cw_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Timberland-Premium-6Inch-Waterproof-Boot-for-Men-in-Yellow-TBL-Yellow-ALT4.png";
const top="https://assets.timberland.eu/images/t_img/f_auto%2Ch_1300%2Ce_sharpen%3A60%2Cw_1300/dpr_2.0/v1712583807/TB110061713-ALT2/Timberland-Premium-6Inch-Waterproof-Boot-for-Men-in-Yellow-TBL-Yellow-ALT2.png";
test("Belgian Vans, Timberland and SNIPES article routes stay retailer and colour specific",()=>{
  assert.equal(vansArticle(new URL(vans)),"VN000D3HY28");
  assert.equal(timberlandArticle(new URL(timber)),"TB110061713");
  assert.equal(timberlandArticle(new URL("https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterproof-boot-voor-heren-in-zwart-TB0A2M84EQ4")),"TB0A2M84EQ4");
  assert.equal(snipesArticle(new URL(snipes)),"103439");
  assert.equal(snipesFootwearArticle(new URL(snipes)),true);
  assert.equal(snipesFootwearArticle(new URL(snipes.replace("103439","103440"))),false);
  for(const [fn,url] of [[vansArticle,vans],[timberlandArticle,timber],[snipesArticle,snipes]] as const){
    const fake=new URL(url);fake.hostname+=".example.org";
    for(const bad of [fake.href,url+"#other",url+"/related",url.replace("nl-be","en-us"),url.replace("https:","http:"),url.replace(".com/",".com:444/")])assert.equal(fn(new URL(bad)),null,bad);
  }
  assert.equal(snipesArticle(new URL("https://www.snipes.com/nl-be/c/schoenen-adidas-samba-og-104")),null);
});
test("Vans: exact published asset and version, larger view and tile rejection",()=>{
  const page=new URL(vans),a=footwearPageAsset(new URL(hero),page)!;
  assert.equal(a.article,"VN000D3HY28");assert.equal(a.width,2000);
  assert.equal(footwearPageAsset(new URL(display),page)?.key,a.key);
  assert.equal(footwearPageAsset(new URL(display),page)?.width,1304);
  assert.equal(footwearPageAsset(new URL(tile),page)?.thumbnail,true);
  assert.equal(followupFullSize(footwearPageAsset(new URL(tile),page)!),false);
  assert.notEqual(footwearPageAsset(new URL(hero.replace("v1751996223","v1751996224")),page)?.key,a.key);
  assert.equal(footwearPageAsset(new URL(hero.replace("VN000D3HY28","VN000D3HNVY")),page),null);
  assert.equal(footwearPageAsset(new URL(hero),new URL(timber)),null);
  for(const bad of [hero+"?w=900",hero+"#other",hero.replace("w_2000","w_9000"),hero.replace("c_fill","c_crop"),hero.replace("Black-HERO.jpg","Black-ALT1.jpg"),hero.replace("assets.vans.eu","assets.vans.eu.example.org"),hero.replace("VN000D3HY28-HERO","VN000D3HY28-SW"),hero.replace(".jpg",".png")])assert.equal(footwearMediaAsset(new URL(bad)),null,bad);
});
test("Timberland: exact observed square renditions and no swatch, marketing or wrong-tenant asset",()=>{
  const page=new URL(timber),a=footwearPageAsset(new URL(front),page)!;
  assert.equal(a.article,"TB110061713");assert.equal(a.width,2600);
  const display=front.replace("h_1300","h_650").replace("w_1300","w_650");
  assert.equal(footwearPageAsset(new URL(display),page)?.key,a.key);
  assert.equal(footwearPageAsset(new URL(display),page)?.width,1300);
  assert.equal(footwearPageAsset(new URL(top),page)?.view,"ALT2");
  assert.notEqual(footwearPageAsset(new URL(top),page)?.key,a.key);
  assert.equal(footwearPageAsset(new URL(front.replace("TB110061713","TB110073001")),page),null);
  assert.equal(footwearPageAsset(new URL(front),new URL(vans)),null);
  for(const bad of [front.replaceAll("ALT4","SW"),front.replaceAll("ALT4","MKTG1"),front.replace("w_1300","w_24"),front.replace("h_1300","h_650"),front.replace("/dpr_2.0/","/"),front.replace("assets.timberland.eu","assets.vans.eu"),front.replace(".png",".jpg")])assert.equal(footwearMediaAsset(new URL(bad)),null,bad);
});
test("Only individually inspected versioned Timberland photos receive view labels",()=>{
  const page=new URL(timber);
  assert.equal(footwearPhotoLabel(new URL(front),page),"product only front view (angled)");
  assert.equal(footwearPhotoLabel(new URL(top),page),"product only top view");
  assert.equal(footwearPhotoLabel(new URL(front.replace("v1712583859","v1712583860")),page),"");
  assert.equal(footwearPhotoLabel(new URL(front.replaceAll("ALT4","ALT5")),page),"");
  assert.equal(footwearPhotoLabel(new URL(hero),new URL(vans)),"");
  assert.equal(followupMediaHost(new URL(front)),true);
  assert.equal(followupPageAsset(new URL(front),page)?.key,footwearPageAsset(new URL(front),page)?.key);
  assert.equal(followupPhotoLabel(new URL(front),page),"product only front view (angled)");
  assert.equal(followupFullSize(followupPageAsset(new URL(hero),new URL(vans))!),true);
  assert.equal(followupPageAsset(new URL(hero),page),null);
  assert.equal(followupMediaHost(new URL("https://asset.snipes.com/images/fallback.png")),false);
});
