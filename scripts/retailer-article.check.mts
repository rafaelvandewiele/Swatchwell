import {test} from "node:test";
import assert from "node:assert/strict";
import {lacosteProductRoute,lacosteSelection,lacosteArticlePath,lacosteSizeNavigation,lacosteColourParameter} from "../supabase/functions/import-wardrobe-product/lacoste-article.ts";
import {lacostePhotoAsset,lacostePagePhotoAsset,adidasProductArticle,adidasPhotoAsset,adidasPagePhotoAsset} from "../supabase/functions/import-wardrobe-product/retailer-article-media.ts";
const l="https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00";
const p=new URL(l+"-59X.html");
const lp="https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=";
const a=new URL("https://www.adidas.be/fr/chaussure-samba-og/B75806.html");
const ap="https://assets.adidas.com/images/w_500%2Cf_auto%2Cq_auto/3bbecbdf584e40398446a8bf0117cf62_9366/Chaussure_Samba_OG_Blanc_B75806_01_00_standard.jpg";
test("Lacoste colour identity across the two observed URL forms",()=>{
  for(const s of [l+".html?color=59X",l+".html?color=59x&size=7",l+"-59X.html?color=59X&utm_source=test",l+"-59X.html?size=7"]){
    const u=new URL(s);assert.equal(lacosteArticlePath(u),p.pathname);assert.equal(lacosteSelection(u)?.colour,"59X");
    assert.equal(lacosteSizeNavigation(u,"size"),u.searchParams.has("size"));assert.equal(lacosteColourParameter(u,"color"),u.searchParams.has("color"));
  }
  assert.notEqual(lacosteArticlePath(new URL(l+".html?color=DPD")),p.pathname);
  assert.equal(lacosteArticlePath(new URL(l+".html")),null);
  assert.equal(lacosteSelection(new URL(l+".html"))?.colour,null);
  for(const s of [l+"-59X.html?color=DPD",l+".html?color=59X&color=DPD",l+".html?COLOR=59X",l+".html?color=59X&size=7&size=8",l+".html?size=7",l+"-59X.html?variant=42",l+"-59X.html?size=blue",l+".html?color=longcode",l+"-59X.html?token=secret"]){
    const u=new URL(s);assert.equal(lacosteSelection(u),null,s);assert.equal(lacosteArticlePath(u),null,s);assert.equal(lacosteSizeNavigation(u,"size"),false,s);
  }
  assert.equal(lacosteProductRoute(new URL(p.href.replace("lacoste.com","lacoste.com.example.org"))),null);
  assert.equal(lacosteProductRoute(new URL("https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/")),null);
  assert.equal(lacosteProductRoute(new URL(p.href.replace("/heren/","/account/"))),null);
});
test("Lacoste exact article and CDN policy, no guessed photo or colour",()=>{
  const small=new URL(lp+"320"),large=new URL(lp+"1600");
  assert.equal(lacostePhotoAsset(small)?.width,320);assert.equal(lacostePhotoAsset(large)?.width,1600);
  assert.equal(lacostePagePhotoAsset(small,p)?.key,lacostePagePhotoAsset(large,p)?.key);
  assert.equal(lacostePagePhotoAsset(large,new URL(l+".html?color=59X&size=7"))?.article,"L1212_59X");
  for(const s of [lp.replace("59X","DPD")+"1600",lp.replace("L1212","L1213")+"1600",lp.replace("nl_BE","fr_BE")+"1600"]){assert.equal(lacostePagePhotoAsset(new URL(s),p),null);}
  for(const s of [lp+"0",lp+"0320",lp+"5761",lp+"1600&imwidth=2000",lp+"1600&crop=center",lp.replace("pctp","unknown")+"1600",lp.replace("Sites-BE-Site","Sites-FR-Site")+"1600",lp.replace("image1.lacoste.com","image1.lacoste.com.example.org")+"1600",lp+"1600#photo"]){assert.equal(lacostePhotoAsset(new URL(s)),null,s);}
  assert.notEqual(lacostePhotoAsset(new URL(lp.replace("_20.jpg","_21.jpg")+"1600"))?.key,lacostePhotoAsset(large)?.key);
  assert.equal(lacostePagePhotoAsset(large,new URL(l+".html")),null);
});
test("adidas observed article code and full opaque file identity",()=>{
  assert.equal(adidasProductArticle(a),"B75806");assert.equal(adidasProductArticle(new URL(a.href.replace("B75806","JH8804"))),"JH8804");
  assert.equal(adidasProductArticle(new URL("https://www.adidas.be/fr/samba")),null);
  const small=new URL(ap),large=new URL(ap.replace("w_500","w_1600"));
  assert.equal(adidasPhotoAsset(small)?.width,500);assert.equal(adidasPhotoAsset(large)?.width,1600);
  assert.equal(adidasPagePhotoAsset(small,a)?.key,adidasPagePhotoAsset(large,a)?.key);
  assert.equal(adidasPagePhotoAsset(large,new URL(a.href+"?utm_source=fixture"))?.article,"B75806");
  for(const s of [ap.replace("B75806","B75807"),ap.replace("B75806","JH8804")])assert.equal(adidasPagePhotoAsset(new URL(s),a),null);
  for(const s of [ap.replace("w_500","w_0"),ap.replace("w_500","w_5761"),ap.replace("f_auto","f_png"),ap.replace("q_auto","q_10"),ap.replace("_9366/","_9366/extra/"),ap+"?width=1800",ap+"#photo",ap.replace("assets.adidas.com","assets.adidas.com.example.org")])assert.equal(adidasPhotoAsset(new URL(s)),null,s);
  assert.notEqual(adidasPhotoAsset(new URL(ap.replace("01_00_standard","02_standard_hover")))?.key,adidasPhotoAsset(small)?.key);
  assert.equal(adidasPagePhotoAsset(large,new URL(a.href+"?color=red")),null);
});
