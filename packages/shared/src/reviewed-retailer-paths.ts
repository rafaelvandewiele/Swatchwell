// Individually observed product routes. Mirror this dependency-free module
// in shared and Edge. No transport, image discovery or release permission.
export type ReviewedPathHint={slug:string;brand?:string;opaqueColour?:boolean;articleEvidence?:boolean;category?:"Shoes"|"T-shirts"};
type Alias={retailer:"torfs"|"arket";article:string;market:string;slug:string;audience?:string;category?:"Shoes"|"T-shirts"};
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
const nav=/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?|collections?|categories?|shop-all|all|sale|blog)$/i;
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length<=500&&!/%(?:2f|5c|00|2e)/i.test(u.pathname)&&!u.pathname.split("/").some(s=>nav.test(s));
const safeSlug=(s:string)=>!s.split("-").some(part=>nav.test(part))&&!/(?:^|-)(?:gift-cards?|size-guide|shop-all)(?:-|$)/i.test(s);
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
const keys=(u:URL)=>{const a:string[]=[];u.searchParams.forEach((_v,k)=>a.push(k));return a;};
function alias(u:URL):Alias|null{
  if(!safe(u))return null;
  if(root(u)==="torfs.be"){
    // Six-digit colour article, optionally followed by two size digits.
    // The full pasted link is retained. Only comparison ignores size.
    const m=u.pathname.match(/^\/nl\/(heren|dames|jongens|meisjes|kinderen)\/schoenen\/(?:[a-z0-9][a-z0-9-]{0,80}\/){0,4}([a-z0-9][a-z0-9-]{2,180})\/(\d{6})(?:\d{2})?\.html$/i);
    if(m&&safeSlug(m[2]))return {retailer:"torfs",article:m[3],market:"nl",slug:m[2],audience:m[1].toLowerCase(),category:"Shoes"};
    const brand=u.pathname.match(/^\/nl\/merken\/exclusief-bij-torfs\/([a-z0-9][a-z0-9-]{2,180})\/(\d{6})(?:\d{2})?\.html$/i);
    if(brand&&safeSlug(brand[1])&&/(?:^|-)(?:sneakers?|schoenen|laarzen|boots|instappers|sandalen)(?:-|$)/i.test(brand[1]))return {retailer:"torfs",article:brand[2],market:"nl",slug:brand[1],category:"Shoes"};
  }
  if(root(u)==="arket.com"){
    // ARKET publishes current direct PDPs and older T-shirt breadcrumb
    // routes. The complete ten-digit code includes the selected colour.
    const m=u.pathname.match(/^\/([a-z]{2}-[a-z]{2})\/(?:(men\/tshirt|children\/staples\/tshirts|women\/tops\/tshirts)\/)?product\/([a-z0-9][a-z0-9-]{2,180})-(\d{10})\/?$/i);
    if(m&&safeSlug(m[3])){
      const slug=m[3].replace(/^crew-neckt-shirt(?=-|$)/i,"crew-neck-t-shirt");
      const tshirt=/(?:^|-)t-?shirt(?:-|$)/i.test(slug);
      if(m[2]&&!tshirt)return null; // do not infer a T-shirt from breadcrumbs alone
      return {retailer:"arket",article:m[4],market:m[1].toLowerCase(),slug,...(tshirt?{category:"T-shirts" as const}:{})};
    }
  }
  return null;
}
export function reviewedRetailerNavigation(u:URL,key:string):boolean{
  const a=alias(u);
  if(a?.retailer!=="torfs"||key!=="cgid"||u.searchParams.getAll(key).length!==1)return false;
  const value=u.searchParams.get(key)??"";
  if(!a.audience)return value==="Exclusiefbijtorfs";
  // Only ordinary category navigation for the audience in this PDP path.
  return new RegExp("^"+a.audience+"-Schoenen(?:-[a-z0-9]{1,40}){0,4}$","i").test(value);
}
function validAliasSelection(u:URL):boolean{
  return keys(u).every(key=>tracking.test(key)||reviewedRetailerNavigation(u,key));
}
export function invalidReviewedRetailerSelection(u:URL):boolean{
  // Retained source URLs strip fragments; they must not hide a conflicting
  // selector before the validation is done.
  const page=new URL(u.href);page.hash="";
  return !!alias(page)&&!validAliasSelection(page);
}
export function reviewedRetailerComparisonPath(u:URL):string|null{
  const a=alias(u);
  return a&&validAliasSelection(u)?"/"+a.market+"/#reviewed="+a.retailer+":"+a.article:null;
}
function gtin13(value:string):boolean{
  return /^\d{13}$/.test(value)&&value.split("").reduce((sum,d,i)=>sum+Number(d)*(i%2===0?1:3),0)%10===0;
}
export function reviewedRetailerPathHint(hostname:string,path:string):ReviewedPathHint|null{
  let u:URL;try{u=new URL("https://"+hostname+path);}catch{return null;}
  if(u.hostname!==hostname||u.pathname!==path||!safe(u))return null;
  const a=alias(u);
  if(a)return {slug:a.slug,brand:a.retailer==="arket"?"ARKET":undefined,opaqueColour:true,articleEvidence:true,category:a.category};
  // A Ralph Lauren item/GTIN is different from the parent style code.
  // Keep the full identifier, do not claim a colour or equate markets.
  if(root(u)==="ralphlauren.be"){
    const m=path.match(/^\/(?:nl|fr|en)\/([a-z0-9][a-z0-9-]{2,180})-(\d{13})\.html$/i);
    if(m&&safeSlug(m[1])&&gtin13(m[2]))return {slug:m[1],brand:"Ralph Lauren",opaqueColour:true,articleEvidence:true};
  }
  if(root(u)==="debijenkorf.be"){
    // Belgian retailer product + full selected variant. Preserve both IDs;
    // do not infer an arbitrary brand or map numeric colour IDs to shades.
    const m=path.match(/^\/d\/([a-z0-9][a-z0-9-]{2,180})-(\d{10})-(\d{15})\/?$/i);
    if(m&&safeSlug(m[1])){
      const brand=m[1].startsWith("river-woods-")?"River Woods":m[1].startsWith("ralph-lauren-")?"Ralph Lauren":undefined;
      return {slug:brand?m[1].replace(/^(?:river-woods|ralph-lauren)-/,""):m[1],brand,opaqueColour:true,articleEvidence:true};
    }
  }
  return null;
}
