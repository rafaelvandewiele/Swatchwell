import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aboutYouProductId, tommyProductSku, aboutYouPhotoAsset } from "../supabase/functions/import-wardrobe-product/marketplace-product.ts";
const about = new URL("https://www.aboutyou.be/p/we-fashion/overhemd-31804808");
const tommy = new URL("https://be.tommy.com/regular-fit-lichtgewicht-oxford-overhemd-mw0mw42287ybr");
const photo = new URL("https://cdn.aboutstatic.com/file/images/d8f05c32a98bbeac6593c3df5eacbcb1.jpg?brightness=0.96&height=480&quality=75&trim=1&width=360");
test("ABOUT YOU uses an exact published product identifier, never a listing", () => {
  assert.equal(aboutYouProductId(about), "31804808");
  assert.equal(aboutYouProductId(new URL(about.href + "?utm_source=example")), "31804808");
  for (const url of [about.href.replace("31804808", "31804808/extra"), "https://www.aboutyou.be/h/hemden-20206", "https://www.aboutyou.be.evil.example/p/we-fashion/overhemd-31804808", about.href.replace("https:", "http:"), about.href + "#other", about.href.replace("www.aboutyou.be", "www.aboutyou.be:8443")]) assert.equal(aboutYouProductId(new URL(url)), null, url);
});
test("Tommy menswear recognises the complete observed style and colour", () => {
  assert.equal(tommyProductSku(tommy), "MW0MW42287YBR");
  assert.equal(tommyProductSku(new URL(tommy.href.replace("ybr", "0gy"))), "MW0MW422870GY");
  for (const url of [tommy.href.replace("ybr", ""), tommy.href.replace("be.tommy.com", "be.tommy.com.example"), tommy.href + "/related", "https://be.tommy.com/heren-overhemden", tommy.href.replace("https://", "https://a:b@")] ) assert.equal(tommyProductSku(new URL(url)), null, url);
});
test("ABOUT YOU CDN permits only the observed opaque JPG asset and bounded transformations", () => {
  assert.equal(aboutYouPhotoAsset(photo), true);
  assert.equal(aboutYouPhotoAsset(new URL("https://cdn.aboutstatic.com/file/images/570cf06ce6ee14a06368258170540e2a.jpg?height=480&quality=75&width=360")), true);
  const large = new URL(photo); large.searchParams.set("height", "1600"); large.searchParams.set("width", "1200");
  assert.equal(aboutYouPhotoAsset(large), true);
  for (const url of [photo.href + "&width=1200", photo.href + "&src=https://example.com/image.jpg", photo.href.replace("width=360", "width=9999"), photo.href.replace("width=360", "width=0"), photo.href.replace("quality=75", "quality=101"), photo.href.replace("brightness=0.96", "brightness=2"), photo.href.replace("trim=1", "trim=0"), photo.href.replace("&width=360", ""), photo.href.replace("/file/images/", "/file/icons/"), photo.href.replace(".jpg", ".svg"), photo.href.replace("cdn.aboutstatic.com", "cdn.aboutstatic.com.evil.example"), photo.href + "#other"]) assert.equal(aboutYouPhotoAsset(new URL(url)), false, url);
});
