// Observed EU storefronts and published media. Keep the selected colour,
// exact file version and view; never fabricate a larger image URL.
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash;
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
const dimensions=(v:string|null)=>v!==null&&/^[1-9]\d{0,3}$/.test(v)&&Number(v)<=5760;
const exactKeys=(u:URL,keys:readonly string[])=>[...u.searchParams.keys()].length===keys.length&&keys.every(k=>u.searchParams.getAll(k).length===1);
export function hackettStyle(page:URL):{style:string;embedded:string|null}|null{
  if(!safe(page)||root(page)!=="hackett.com")return null;
  const m=page.pathname.match(/^\/eu\/en_(?:be|lu|ie|at)\/pd\/[a-z0-9][a-z0-9-]{2,180}-(HM\d{6,7})(\d{3})?\.html$/);
  return m?{style:m[1],embedded:m[2]??null}:null;
}
export function hackettSelection(page:URL):{style:string;colour:string|null}|null{
  const route=hackettStyle(page);
  if(!route)return null;
  const keys=[...page.searchParams.keys()].filter(k=>!tracking.test(k));
  if(keys.some(k=>k!=="color"||page.searchParams.getAll(k).length!==1))return null;
  const colour=page.searchParams.get("color");
  if(colour!==null&&(!/^\d{3}$/.test(colour)||route.embedded!==null&&route.embedded!==colour))return null;
  return {style:route.style,colour:route.embedded??colour};
}
export function brooksArticle(page:URL):string|null{
  if(!safe(page)||root(page)!=="brooksbrothers.eu")return null;
  // The numeric US style and nine-digit selected colour are both published.
  const m=page.pathname.match(/^\/en-(?:be|nl|ie|gr|hr|ro|gb)\/men\/clothing\/casual-shirts\/[a-z0-9][a-z0-9-]{2,180}-(\d{10}US\d{9})\.html$/);
  return m?.[1]??null;
}
export function sarenzaArticle(page:URL):string|null{
  if(!safe(page)||root(page)!=="sarenza.com")return null;
  return page.pathname.match(/^\/be\/nl\/[a-z0-9][a-z0-9-]{2,180}\/PCID_(\d{6,9})\.html$/)?.[1]??null;
}
// INNO's official category pages publish UUID product references. The UUID
// is product identity, not proof of a particular selected colour.
export function innoProductId(page:URL):string|null{
  if(!safe(page)||root(page)!=="inno.be")return null;
  return page.pathname.match(/^\/(?:nl|fr)\/[a-z0-9][a-z0-9-]{2,180}\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.html$/i)?.[1]?.toLowerCase()??null;
}
// The public INNO home page exposes this editorial library. Its photos
// are not product gallery evidence, even when they are high resolution.
export function innoEditorialMedia(u:URL):boolean{
  return root(u)==="inno.be"&&/^\/dw\/image\/v2\/BFHR_PRD\/on\/demandware\.static\/-\/Library-Sites-Shared-Library-Inno\//i.test(u.pathname);
}
export function finalCatalogRoute(page:URL):boolean{
  if(!safe(page))return false;
  if(hackettStyle(page)||brooksArticle(page)||sarenzaArticle(page)||innoProductId(page))return true;
  if(root(page)==="sinsay.com")return /^\/de\/de\/[a-z0-9][a-z0-9-]{2,180}-[a-z0-9]{5}-[a-z0-9]{3}\/?$/i.test(page.pathname);
  if(root(page)==="peek-cloppenburg.de")return /^\/de\/p\/[a-z0-9][a-z0-9-]{2,180}-\d{7}\/?$/i.test(page.pathname);
  return false;
}
const brooksMediaPath=(u:URL)=>root(u)==="brooksbrothers.eu"&&u.pathname.startsWith("/dw/image/v2/");
export const finalMediaPath=(u:URL)=>u.hostname==="images.hackett.com"||u.hostname==="cdn.sarenza.cloud"||brooksMediaPath(u);
export const finalMediaRetailer=(u:URL)=>u.hostname==="images.hackett.com"?"hackett":u.hostname==="cdn.sarenza.cloud"?"sarenza":brooksMediaPath(u)?"brooksbrothers":null;
export function finalMediaAsset(u:URL){
  if(!safe(u)||!finalMediaPath(u))return null;
  const key=u.origin+u.pathname;
  if(u.hostname==="cdn.sarenza.cloud"){
    const m=u.pathname.match(/^\/_img\/productsv4\/(\d{10})\/\1_(\d{6,9})_(\d{2})\.jpg$/);
    if(!m||u.search)return null;
    return {article:m[2],key,width:null,view:m[3],cropped:false,thumbnail:false};
  }
  if(u.hostname==="images.hackett.com"){
    const m=u.pathname.match(/^\/dw\/image\/v2\/BLRQ_PRD\/on\/demandware\.static\/-\/Sites-hkt-master-catalog\/default\/dw[0-9a-f]{8}\/images\/hi-res\/(HM\d{6,7})_(\d{3})_(\d{2})_MO\.jpg$/);
    if(!m||!exactKeys(u,["q","sw"])||u.searchParams.get("q")!=="60"||!dimensions(u.searchParams.get("sw")))return null;
    const width=Number(u.searchParams.get("sw"));
    // MO is a published suffix, not verified evidence of a particular view.
    return {article:m[1]+m[2],key,width,view:m[3],cropped:false,thumbnail:width<600};
  }
  const m=u.pathname.match(/^\/dw\/image\/v2\/BGDG_PRD\/on\/demandware\.static\/-\/Sites-42\/default\/dw[0-9a-f]{8}\/images\/zoom\/(\d{10}US)_(\d{9})_(\d{1,2})\.jpg$/);
  if(!m||!exactKeys(u,["sh","sm","sw"])||u.searchParams.get("sm")!=="fit"||!dimensions(u.searchParams.get("sw"))||!dimensions(u.searchParams.get("sh")))return null;
  const width=Number(u.searchParams.get("sw")),height=Number(u.searchParams.get("sh"));
  // Preserve the published asset and fit operation. Fit's bounding box is
  // not proof of actual dimensions; require binary validation afterwards.
  return {article:m[1]+m[2],key,width,view:m[3],cropped:false,thumbnail:Math.min(width,height)<600||Math.max(width,height)<1000};
}
export function finalPageAsset(u:URL,page:URL){
  const asset=finalMediaAsset(u);
  if(!asset)return null;
  let expected:string|null;
  if(u.hostname==="images.hackett.com"){
    const selection=hackettSelection(page);expected=selection?.colour?selection.style+selection.colour:null;
  }else{
    if([...page.searchParams.keys()].some(k=>!tracking.test(k)))return null;
    expected=u.hostname==="cdn.sarenza.cloud"?sarenzaArticle(page):brooksArticle(page);
  }
  return expected===asset.article?asset:null;
}
export function finalPhotoLabel(u:URL,page:URL):string{
  const a=finalPageAsset(u,page);
  if(!a)return "";
  if(u.hostname==="cdn.sarenza.cloud"&&a.key==="https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg")return "product only front view (angled)";
  if(a.article==="1000095299US100199963"){
    if(a.key.endsWith("/dw20c84e9d/images/zoom/1000095299US_100199963_0.jpg"))return "on model front view";
    if(a.key.endsWith("/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg"))return "product only front view";
  }
  return "";
}
