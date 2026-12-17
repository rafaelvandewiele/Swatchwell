// Exact, observed product and media URL contracts. No network, no URL synthesis
// and no authority to activate a retailer. Dimensions still need byte validation.
export type CatalogueRetailer="dickies"|"sarenza"|"brooksbrothers"|"clarks";
export type CatalogueArticle={retailer:CatalogueRetailer;article:string};
export type CataloguePhoto=CatalogueArticle&{key:string;width:number|null;height:number|null;packshot:boolean;view:string};
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length<=500&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
const dimension=(value:string|null):number|null=>value!==null&&/^[1-9]\d{0,3}$/.test(value)&&Number(value)<=5760?Number(value):null;
const exactKeys=(u:URL,keys:readonly string[])=>{const actual:string[]=[];u.searchParams.forEach((_value,key)=>actual.push(key));return actual.length===keys.length&&keys.every(key=>u.searchParams.getAll(key).length===1);};
export function catalogueArticle(u:URL):CatalogueArticle|null{
  if(!safe(u)||u.pathname.split("/").some(s=>/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?)$/i.test(s)))return null;
  if(root(u)==="dickies.eu"){
    const m=u.pathname.match(/^\/(?:en|nl|fr)-be\/products\/[a-z0-9][a-z0-9-]{2,160}-(dk0a[a-z0-9]{7})1-[a-z0-9][a-z0-9-]{0,40}\/?$/i);
    return m?{retailer:"dickies",article:m[1].toUpperCase()}:null;
  }
  if(root(u)==="sarenza.com"){
    const m=u.pathname.match(/^\/be\/nl\/[a-z0-9][a-z0-9-]{2,180}\/PCID_(\d{6,9})\.html$/);
    return m?{retailer:"sarenza",article:m[1]}:null;
  }
  if(root(u)==="brooksbrothers.eu"){
    const m=u.pathname.match(/^\/en-(?:be|nl|ie|gr|hr|ro|gb)\/men\/clothing\/casual-shirts\/[a-z0-9][a-z0-9-]{2,180}-(\d{10}US\d{9})\.html$/);
    return m?{retailer:"brooksbrothers",article:m[1]}:null;
  }
  if(root(u)==="clarks.com"){
    const m=u.pathname.match(/^\/(?:en|nl|fr)-(?:be|nl)\/[a-z0-9][a-z0-9-]{2,180}\/(\d{8})-p\/?$/i);
    return m?{retailer:"clarks",article:m[1]}:null;
  }
  return null;
}
export function catalogueSku(retailer:CatalogueRetailer,sku:unknown):string|null{
  if(typeof sku!=="string")return null;
  const value=sku.trim().toUpperCase();
  if(retailer==="dickies")return /^DK0A[A-Z0-9]{7}1?$/.test(value)?value.slice(0,11):null;
  if(retailer==="sarenza")return /^\d{6,9}$/.test(value)?value:null;
  if(retailer==="brooksbrothers")return /^\d{10}US_?\d{9}$/.test(value)?value.replace("_",""):null;
  return /^\d{8}$/.test(value)?value:null;
}
// Same-origin media routes must not be accepted as product pages; the caller
// handles these explicitly, including the exact shared Amplience tenant.
export function catalogueMediaRetailer(u:URL):CatalogueRetailer|null{
  if(root(u)==="dickies.eu"&&u.pathname.startsWith("/cdn/shop/files/"))return "dickies";
  if(root(u)==="brooksbrothers.eu"&&u.pathname.startsWith("/dw/image/v2/"))return "brooksbrothers";
  if(u.hostname==="cdn.sarenza.cloud")return "sarenza";
  if(u.hostname==="cdn.media.amplience.net"&&u.pathname.startsWith("/i/clarks/"))return "clarks";
  return null;
}
export function cataloguePhoto(u:URL):CataloguePhoto|null{
  const retailer=catalogueMediaRetailer(u);
  if(!retailer||!safe(u))return null;
  const key=u.origin+u.pathname;
  if(retailer==="dickies"){
    const m=u.pathname.match(/^\/cdn\/shop\/files\/(dk0a[a-z0-9]{7})-(\d{1,2})\.jpg$/i);
    const v=u.searchParams.get("v"),w=u.searchParams.get("width"),width=dimension(w);
    // Only the published version and optional width; reject every crop,
    // unknown transform, or unsigned versionless asset.
    if(!m||v===null||!/^\d{1,16}$/.test(v)||!exactKeys(u,w===null?["v"]:["v","width"])||w!==null&&width===null)return null;
    return {retailer,article:m[1].toUpperCase(),view:m[2],key:key+"?v="+v,width,height:null,packshot:false};
  }
  if(retailer==="sarenza"){
    const m=u.pathname.match(/^\/_img\/productsv4\/(\d{10})\/\1_(\d{6,9})_(\d{2})\.jpg$/);
    return m&&!u.search?{retailer,article:m[2],view:m[3],key,width:null,height:null,packshot:false}:null;
  }
  if(retailer==="brooksbrothers"){
    const m=u.pathname.match(/^\/dw\/image\/v2\/BGDG_PRD\/on\/demandware\.static\/-\/Sites-42\/default\/dw[0-9a-f]{8}\/images\/zoom\/(\d{10}US)_(\d{9})_(\d{1,2})\.jpg$/);
    const width=dimension(u.searchParams.get("sw")),height=dimension(u.searchParams.get("sh"));
    if(!m||!exactKeys(u,["sh","sm","sw"])||u.searchParams.get("sm")!=="fit"||width===null||height===null)return null;
    // Bounding box, not measured raster dimensions. Preserve its ratio.
    const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a,d=gcd(width,height);
    return {retailer,article:m[1]+m[2],view:m[3],key:key+"?sm=fit#"+width/d+":"+height/d,width,height,packshot:false};
  }
  const m=u.pathname.match(/^\/i\/clarks\/(\d{8})_([A-Z]{2})_(\d{1,2})$/);
  const width=dimension(u.searchParams.get("w"));
  if(!m||!exactKeys(u,["fmt","img404","qlt","w"])||u.searchParams.get("fmt")!=="auto"||u.searchParams.get("img404")!=="imageNotFound"||u.searchParams.get("qlt")!=="75"||width===null)return null;
  // Footwear square rendition: minimum long side must also be met. Width
  // alone cannot establish decoded quality; smaller gallery thumbs fail.
  return {retailer,article:m[1],view:m[2]+"_"+m[3],key:key+"?fmt=auto&img404=imageNotFound&qlt=75",width,height:width<1000?width:null,packshot:false};
}
export function cataloguePhotoLabel(asset:CataloguePhoto,page:URL):string{
  const article=catalogueArticle(page);
  if(article?.retailer!==asset.retailer||article.article!==asset.article)return "";
  if(asset.retailer==="sarenza"&&asset.key==="https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg")return "product only front view (angled)";
  if(asset.retailer==="brooksbrothers"&&asset.article==="1000095299US100199963"){
    if(asset.key.includes("/dw20c84e9d/images/zoom/1000095299US_100199963_0.jpg?"))return "on model front view";
    if(asset.key.includes("/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg?"))return "product only front view";
  }
  if(asset.retailer==="clarks"&&asset.article==="26188312")return asset.view==="GW_4"?"product only front view":asset.view==="GW_1"||asset.view==="GW_2"?"product only side view":asset.view==="GW_3"?"sole detail photo":"";
  return "";
}
