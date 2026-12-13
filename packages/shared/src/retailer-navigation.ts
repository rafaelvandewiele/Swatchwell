import { isActiveImportUrl } from "./retailer-release.ts";

// A storefront home or known catalogue page cannot identify an exact garment.
// Check the ten provisional storefronts separately. No new import permission.
// Keep collection-scoped /products/ routes available for genuine garments.
const collection=/^\/(?:[a-z]{2}(?:-[a-z]{2,3})?\/)?collections(?:\/[a-z0-9][a-z0-9-]{0,180})?\/?$/i;
const navigation:Readonly<Record<string,RegExp>>={
  "amiparis.com":collection,
  "arte-antwerp.com":collection,
  "bellerose.com":collection,
  "colorfulstandard.com":collection,
  "danjohn.com":collection,
  "no-excess.com":collection,
  "brooklyn.be":/^\/nl\/heren(?:\/hemden)?\/?$/i,
  "e5.be":/^\/nl\/(?:heren\/herenkleding\/(?:basics\/)?hemden|acties\/(?:outlet|stapelkortingen))\/?$/i,
  "e5mode.be":/^\/nl\/(?:heren\/herenkleding\/(?:basics\/)?hemden|acties\/(?:outlet|stapelkortingen))\/?$/i,
  "charlestyrwhitt.com":/^\/eu\/en_[a-z]{2}\/mens-shirts\/?$/i,
  "ctshirts.com":/^\/eu\/en_[a-z]{2}\/mens-shirts\/?$/i,
  "uniqlo.com":/^\/be\/(?:nl|fr|en)(?:\/men(?:\/shirts-and-polos)?)?\/?$/i,
};
export function isKnownRetailerNavigation(value:unknown):boolean {
  if(typeof value!=="string"&&!(value instanceof URL))return false;
  try {
    const url=new URL(value instanceof URL?value.href:value.trim());
    if(!isActiveImportUrl(url.href))return false;
    if(url.pathname==="/")return true;
    return navigation[url.hostname.replace(/^www\./,"")]?.test(url.pathname)??false;
  }catch{return false;}
}
