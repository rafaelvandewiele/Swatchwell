import {normalizePrivateImportRequestUrl} from "./product-evidence.ts";

// A selected colour must not silently fall back to another colour or an
// opaque, generic image. Scope this guard to the documented BE/NL PDPs.
export type UniqloPhotoSelection={article:string;colour:string|null};
export function uniqloPhotoSelection(page:URL):UniqloPhotoSelection|null{
  if(!["uniqlo.com","www.uniqlo.com"].includes(page.hostname))return null;
  const match=page.pathname.match(/^\/(?:be\/(?:nl|fr|en)|nl\/nl)\/products\/E(\d{6})-\d{3}\/\d{2}\/?$/);
  if(!match||![...page.searchParams.keys()].some(key=>key.toLowerCase()==="colordisplaycode"))return null;
  const normalized=normalizePrivateImportRequestUrl(page.href);
  const colour=normalized?new URL(normalized).searchParams.get("colorDisplayCode"):null;
  return {article:match[1],colour:colour&&/^\d{2}$/.test(colour)?colour:null};
}
export function matchesUniqloPhotoSelection(url:URL,selection:UniqloPhotoSelection):boolean{
  if(!selection.colour||url.protocol!=="https:"||url.hostname!=="image.uniqlo.com"||url.username||url.password||url.port||url.hash||
     url.href.length>2048||/%(?:2f|5c|00|2e)/i.test(url.pathname))return false;
  // The documented EU and WesternCommon item galleries expose the article
  // in the directory and the colour in the filename. Both must agree.
  const m=url.pathname.match(/^\/UQ\/ST3\/(?:eu|WesternCommon)\/imagesgoods\/(\d{6})\/item\/(?:eu)?goods_(\d{2})_([a-z0-9][a-z0-9_-]{0,120})\.(?:jpg|jpeg|png|webp)$/i);
  if(!m||m[1]!==selection.article||m[2]!==selection.colour)return false;
  const filenameArticle=m[3].match(/^(\d{5,})(?:_|-|$)/)?.[1];
  if(filenameArticle&&filenameArticle!==selection.article)return false;
  // Do not guess what an undocumented transformation selects. Only a
  // single ordinary numeric width may accompany the published asset.
  const keys=[...url.searchParams.keys()];
  if(keys.length===0)return true;
  const width=url.searchParams.get("width")??"";
  return keys.length===1&&keys[0]==="width"&&/^[1-9]\d{0,3}$/.test(width)&&Number(width)<=5760;
}
