// Observed Belgian catalogue routes. Full colour/article identity is retained;
// do not equate different storefronts or invent gallery URLs.
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash;
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
export function primarkArticle(u:URL):string|null{
  if(!safe(u)||root(u)!=="primark.com")return null;
  return u.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{2,180}-(\d{12})\/?$/i)?.[1]??null;
}
// Cast Iron and Vanguard have separate official storefronts under the
// PME Legend domain. Their observed shirt codes include the full colour.
export function justbrandsShirtArticle(u:URL):string|null{
  if(!safe(u))return null;
  const prefix=u.hostname==="castiron.pme-legend.com"?"csi":u.hostname==="vanguard.pme-legend.com"?"vsi":null;
  if(!prefix)return null;
  const m=u.pathname.match(/^\/(?:nl|be)\/nl\/[a-z0-9][a-z0-9-]{2,180}-((?:csi|vsi)s?(?:\d{5}|\d{7})-\d{3,4})\/?$/i);
  return m&&m[1].toLowerCase().startsWith(prefix)?m[1].toUpperCase():null;
}
export function catalogProductRoute(u:URL):boolean{
  if(!safe(u))return false;
  if(primarkArticle(u)||justbrandsShirtArticle(u))return true;
  if(root(u)==="reserved.com")return /^\/be\/(?:nl|fr)\/[a-z0-9][a-z0-9-]{2,180}-\d{3}[a-z0-9]{2}-[a-z0-9]{3}\/?$/i.test(u.pathname);
  if(root(u)==="calvinklein.be")return /^\/[a-z0-9][a-z0-9-]{2,180}-lv\d{3}[a-z]{2}\d{3}[a-z0-9]{3}\/?$/i.test(u.pathname);
  if(root(u)==="stradivarius.com")return /^\/be\/[a-z0-9][a-z0-9-]{2,180}-l\d{8}\/?$/i.test(u.pathname);
  return false;
}
// Amplience is shared with Carhartt. The tenant, not just its hostname,
// must match Primark. The observed gallery URLs have no transformation.
export const primarkMediaPath=(u:URL)=>u.hostname==="cdn.media.amplience.net"&&u.pathname.startsWith("/i/primark/");
export function primarkMediaAsset(u:URL){
  if(!safe(u)||!primarkMediaPath(u)||u.search)return null;
  const m=u.pathname.match(/^\/i\/primark\/(\d{12})_(\d{2})$/);
  return m?{article:m[1],view:m[2],key:u.href,width:null,cropped:false}:null;
}
export function primarkPageAsset(u:URL,page:URL){
  const article=primarkArticle(page),asset=primarkMediaAsset(u);
  return article&&asset?.article===article?asset:null;
}
export function primarkPhotoLabel(u:URL,page:URL):string{
  const a=primarkPageAsset(u,page);
  // Individually observed photos only. A view number is not a universal
  // product-only convention. White _05 was unavailable, so no label for it.
  if(a?.article==="991183046804"&&a.view==="05")return "product only front view";
  if(a?.article==="991183046002")return a.view==="01"?"on model front view":a.view==="03"?"on model side view":a.view==="06"?"detail photo":"";
  return "";
}
