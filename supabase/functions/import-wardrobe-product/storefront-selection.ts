// Individually observed retailer paths and selectors, shared byte-for-byte
// by the clients and the Edge. No transport, photo discovery or release grant.
export type StorefrontHint={slug:string;brand?:string;opaqueColour:true;articleEvidence:true;category?:"Shoes"|"T-shirts"};
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
const nav=/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?|collections?|categories?|shop-all|all|sale|blog)$/i;
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length<=500&&!/%(?:2f|5c|00|2e)/i.test(u.pathname)&&!u.pathname.split("/").some(s=>nav.test(s));
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
const keys=(u:URL)=>{const a:string[]=[];u.searchParams.forEach((_v,k)=>{if(!tracking.test(k))a.push(k);});return a;};
const safeSlug=(s:string)=>!s.split("-").some(part=>nav.test(part))&&!/(?:^|-)(?:gift-cards?|size-guide|shop-all)(?:-|$)/i.test(s);
function uniqlo(u:URL):boolean{
  return safe(u)&&root(u)==="uniqlo.com"&&/^\/(?:be\/(?:nl|fr|en)|nl\/nl)\/products\/E\d{6}-\d{3}\/\d{2}\/?$/.test(u.pathname);
}
function massimo(u:URL):{article:string;slug:string|null}|null{
  if(!safe(u)||root(u)!=="massimodutti.com")return null;
  const m=u.pathname.match(/^\/be\/(?:([a-z0-9][a-z0-9-]{2,180}))?-l(\d{8})\/?$/i);
  return m&&(!m[1]||safeSlug(m[1]))?{article:m[2],slug:m[1]??null}:null;
}
function weekday(u:URL):{article:string;slug:string;short:boolean}|null{
  if(!safe(u)||root(u)!=="weekday.com")return null;
  const m=u.pathname.match(/^\/en-eu\/p\/(?:men|women)\/(?:[a-z0-9][a-z0-9-]{0,80}\/){1,5}([a-z0-9][a-z0-9-]{2,180})-(\d{10}|\d{3})\/?$/i);
  return m&&safeSlug(m[1])?{article:m[2],slug:m[1],short:m[2].length===3}:null;
}
function ecco(u:URL):boolean{
  // The documented Soft 7 shoe family, with separate style and colour codes.
  return safe(u)&&u.hostname==="be.ecco.com"&&/^\/product\/ecco-soft-7\/\d{6}\/\d{5}\/?$/i.test(u.pathname);
}
// The two numeric suffixes are distinct: brand style and the selected
// seven-digit e5 catalogue article. Keep both; do not infer a colour from either.
export function e5ArticleRoute(u:URL):{style:string;article:string}|null{
  if(!safe(u)||root(u)!=="e5.be")return null;
  const m=u.pathname.match(/^\/(?:nl|fr)\/([a-z0-9][a-z0-9-]{2,180})-(\d{8})-(\d{7})\/?$/i);
  return m&&safeSlug(m[1])?{style:m[2],article:m[3]}:null;
}
export function e5SelectedArticle(u:URL):{style:string;article:string}|null{
  const route=e5ArticleRoute(u);
  return route&&keys(u).length===0?route:null;
}
function validUniqlo(u:URL):boolean{
  const k=keys(u),colour=u.searchParams.get("colorDisplayCode"),size=u.searchParams.get("sizeDisplayCode");
  return k.every(x=>(x==="colorDisplayCode"||x==="sizeDisplayCode")&&u.searchParams.getAll(x).length===1)&&
    (colour===null||/^\d{2}$/.test(colour))&&(size===null||colour!==null&&/^0(?:0[1-9]|[1-9]\d)$/.test(size));
}
function validMassimo(u:URL):boolean{
  const k=keys(u);
  // A published pelement selects a specific colour. Never conflate it with
  // the default parent or accept duplicate, opaque or competing selectors.
  return k.length===0||k.length===1&&k[0]==="pelement"&&/^\d{8}$/.test(u.searchParams.get("pelement")??"");
}
export function invalidStorefrontSelection(u:URL):boolean{
  const page=new URL(u.href);page.hash="";
  if(uniqlo(page))return !validUniqlo(page);
  if(massimo(page))return !validMassimo(page);
  if(weekday(page)||ecco(page)||e5ArticleRoute(page))return keys(page).length!==0;
  return false;
}
export function storefrontSizeNavigation(u:URL,key:string):boolean{
  return key==="sizeDisplayCode"&&uniqlo(u)&&validUniqlo(u)&&u.searchParams.has(key);
}
export function storefrontComparisonPath(u:URL):string|null{
  const e5=e5SelectedArticle(u);
  if(e5?.style==="30205626"&&e5.article==="8337249"&&
     /^\/(?:nl\/matinique-blauw-hemd|fr\/matinique-chemise-bleue)-regular-fit-30205626-8337249\/?$/i.test(u.pathname))
    return "/#e5=30205626-8337249";
  const m=massimo(u);
  if(m&&validMassimo(u)&&u.searchParams.has("pelement"))return "/be/#massimo="+m.article;
  const w=weekday(u);
  // The shorter three-digit suffix is not a globally unique article code.
  // Its entire path must remain distinct, including the readable product.
  if(w&&!w.short&&keys(u).length===0)return "/en-eu/#weekday="+w.article;
  return null;
}
export function storefrontPathHint(hostname:string,path:string):StorefrontHint|null{
  let u:URL;try{u=new URL("https://"+hostname+path);}catch{return null;}
  if(u.hostname!==hostname||u.pathname!==path||!safe(u))return null;
  const w=weekday(u);
  if(w){
    // Weekday is a multi-brand seller (also Monki and Cheap Monday).
    // Do not fill the brand from its hostname or map opaque colour IDs.
    return {slug:w.slug,opaqueColour:true,articleEvidence:true};
  }
  if(ecco(u))return {slug:"ECCO Soft 7",brand:"ECCO",category:"Shoes",opaqueColour:true,articleEvidence:true};
  const m=massimo(u);
  if(m&&!m.slug){
    // These individually documented opaque articles have readable garment
    // titles on the official page. Unknown IDs still need manual entry.
    const known:Readonly<Record<string,string>>={
      "00773172":"Cotton T-shirt",
      "01902299":"Regular fit linen shirt",
      "01965276":"Linen shirt",
      "02006284":"Regular fit check shirt",
    };
    if(known[m.article])return {slug:known[m.article],brand:"Massimo Dutti",opaqueColour:true,articleEvidence:true};
  }
  return null;
}
