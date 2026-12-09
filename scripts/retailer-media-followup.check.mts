import {test} from "node:test";
import assert from "node:assert/strict";
import {dickiesArticle,nextArticle,followupMediaAsset,followupPageAsset,followupFullSize,followupPhotoLabel} from "../supabase/functions/import-wardrobe-product/retailer-media-followup.ts";
const d=new URL("https://dickies.eu/en-be/products/hickory-long-sleeve-work-shirt-dk0a889sri21-blue");
const n=new URL("https://www.nextdirect.com/be/en/style/su620384/f30002");
const dp="https://dickies.eu/cdn/shop/files/DK0A889SRI2-1.jpg?v=1780916525";
const np="https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg";
test("Belgian product article selectors stay colour specific",()=>{
  assert.equal(dickiesArticle(d),"DK0A889SRI2");
  assert.equal(dickiesArticle(new URL("https://dickies.eu/en-be/products/247-garment-dye-work-shirt-dk0a88n9blk1-black")),"DK0A88N9BLK");
  assert.equal(nextArticle(n),"F30002");
  assert.equal(nextArticle(new URL("https://www.nextdirect.com/be/en/style/su499306/al0131")),"AL0131");
  for(const s of [d.href.replace("dickies.eu","dickies.eu.example"),d.href+"/related",d.href+"#other",d.href.replace("https:","http:"),"https://dickies.eu/en-be/collections/men-shirts"])assert.equal(dickiesArticle(new URL(s)),null);
  for(const s of [n.href.replace("nextdirect.com","nextdirect.com.example"),n.href+"/other",n.href+"#other",n.href.replace("/be/","/nl/"),"https://www.nextdirect.com/be/en/shop/mens/clothing/shirts"])assert.equal(nextArticle(new URL(s)),null);
});
test("Dickies validates published file version and rejects crops or undersized views",()=>{
  const large=followupPageAsset(new URL(dp+"&width=800"),d)!;
  assert.equal(large.article,"DK0A889SRI2");assert.equal(followupFullSize(large),true);
  const small=followupPageAsset(new URL(dp+"&width=160&height=160&crop=center"),d)!;
  assert.equal(followupFullSize(small),false);
  assert.equal(large.key,small.key);
  assert.notEqual(followupPageAsset(new URL(dp.replace("1780916525","1780916526")),d)?.key,large.key);
  assert.equal(followupPageAsset(new URL(dp.replace("RI2","BLK")),d),null);
  for(const u of [dp+"&width=800&width=1200",dp+"&width=0",dp+"&width=6000",dp+"&crop=faces",dp+"&height=800",dp+"&token=secret",dp.replace("/files/","/swatches/"),dp+"#other"])assert.equal(followupMediaAsset(new URL(u)),null,u);
  assert.equal(followupPhotoLabel(new URL(dp),d),"");
});
test("Next rejects swatches, other articles, unknown transformations and small photos",()=>{
  const large=followupPageAsset(new URL(np+"?im=Resize%2Cwidth%3D750"),n)!;
  const small=followupPageAsset(new URL(np+"?im=Resize,width=180"),n)!;
  assert.equal(large.key,small.key);assert.equal(followupFullSize(large),true);assert.equal(followupFullSize(small),false);
  assert.equal(followupPageAsset(new URL(np.replace("F30002","F30003")),n),null);
  assert.notEqual(followupPageAsset(new URL(np.replace("s7","s8")),n)?.key,large.key);
  for(const s of [np+"?im=Resize,width=9999",np+"?im=Resize,width=750&im=Resize,width=180",np+"?im=Crop,width=750",np+"?width=750",np+"#other",np.replace("/3_4Ratio/product/lge/","/AltItemSwatch/11x11/"),np.replace("xcdn.next.co.uk","xcdn.next.co.uk.example")])assert.equal(followupMediaAsset(new URL(s)),null,s);
  assert.equal(followupPhotoLabel(new URL(np),n),"product only front view");
  assert.equal(followupPhotoLabel(new URL(np.replace("s7","s2")),n),"on model");
  assert.equal(followupPhotoLabel(new URL(np.replace("s7","s8")),n),"detail photo");
  assert.equal(followupPhotoLabel(new URL(np),new URL(n.href.replace("su620384","su620385"))),"");
});
