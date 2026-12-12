import { isActiveImportUrl } from "./retailer-release.ts";

// A storefront home page cannot identify an exact garment. Do not spend
// quota or contact a retailer merely because its host is in the release list.
// Do not guess other navigation routes or broaden the current allowlist.
export function isKnownRetailerNavigation(value:unknown):boolean {
  if(typeof value!=="string"&&!(value instanceof URL))return false;
  try {
    const url=new URL(value instanceof URL?value.href:value.trim());
    return url.pathname==="/"&&isActiveImportUrl(url.href);
  }catch{return false;}
}
