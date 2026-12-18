// Narrow, historically observed product/gallery contracts. These are parser
// checks, NOT a new release grant, remote request or live catalogue claim.
// In particular an opaque image URL does not itself establish membership.
import {zalandoArticleSku,productLinkRelation,normalizePrivateImportRequestUrl} from "./product-evidence.ts";
import {MIN_PHOTO_SHORT_SIDE,MIN_PHOTO_LONG_SIDE} from "./image-quality.ts";
import {extraArticle,extraSku,extraPublishedAsset,type ExtraRetailer} from "./extra-article-photo.ts";
import {selectedRetailerRoute,selectedRetailerArticle} from "./selected-retailer-article.ts";
export type ArticlePhotoRoute={retailer:"zalando"|"mango"|"adidas"|"newbalance"|ExtraRetailer;article:string|null;parent?:string;market?:string};
export type ArticlePhoto={key:string;width:number|null;height:number|null;packshot:boolean};

function safe(url:URL):boolean{
  return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&!url.hash&&
    !/%(?:2f|5c|00|2e)/i.test(url.pathname);
}
function mangoArticle(page:URL):string|null{
  if(!safe(page)||page.hostname!=="shop.mango.com")return null;
  const match=page.pathname.match(/^\/[a-z]{2}\/[a-z]{2}\/p\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}(\d{8})\/(\d{2})\/\d{2}\/?$/i);
  return match?match[1]+"-"+match[2]:null;
}
export function adidasProductArticle(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||!/^(?:www\.)?adidas\.(?:be|nl|com)$/.test(page.hostname))return null;
  return page.pathname.match(/^\/(?:nl|fr|en|de)\/[a-z0-9][a-z0-9-]{2,180}\/((?:[a-z]\d{5}|[a-z]{2}\d{4}))\.html$/i)?.[1]?.toUpperCase()??null;
}
// The official product page publishes a width transformation and opaque
// directory. Never synthesize a larger URL or equate two view directories.
export function adidasPhotoAsset(url:URL):(ArticlePhoto&{article:string;view:string})|null{
  if(url.hostname!=="assets.adidas.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash||url.search)return null;
  const parts=url.pathname.split("/");
  if(parts.length!==5||parts[1]!=="images"||!/^\w{32}_\d{4}$/.test(parts[3])||!(/^[a-f0-9]{32}_\d{4}$/i.test(parts[3])))return null;
  let transform:string;
  try{transform=decodeURIComponent(parts[2]);}catch{return null;}
  const size=transform.match(/^w_([1-9]\d{0,3}),f_auto,q_auto$/);
  const file=parts[4].match(/^[a-z0-9_-]{1,180}_((?:[a-z]\d{5}|[a-z]{2}\d{4}))_(\d{2})(?:_\d{2})?_standard(?:_hover)?\.jpg$/i);
  if(!size||Number(size[1])>5760||!file)return null;
  return {key:url.origin+"/images/f_auto,q_auto/"+parts[3]+"/"+parts[4],width:Number(size[1]),article:file[1].toUpperCase(),view:file[2],height:null,packshot:false};
}

function nbRoute(page:URL):ArticlePhotoRoute|null{
  if(!safe(page)||!["www.newbalance.be","newbalance.be"].includes(page.hostname))return null;
  const match=page.pathname.match(/^\/(?:fr|nl|en)\/pd\/574\/((?:U|ML|WL)574)(?:V2-(\d{5})|([A-Z0-9]{2,5})-[A-Z]{1,2}-\d{2,3})\.html$/);
  if(!match)return null;
  const keys=[...page.searchParams.keys()];
  if(match[3])return {retailer:"newbalance",article:keys.length===0?match[1]+match[3]:null};
  const key="dwvar_"+match[1]+"V2-"+match[2]+"_style";
  const value=page.searchParams.get(key)??"";
  return {retailer:"newbalance",article:keys.length===1&&keys[0]===key&&page.searchParams.getAll(key).length===1&&
    new RegExp("^"+match[1]+"[A-Z0-9]{2,5}$").test(value)?value:null};
}
export function observedArticlePhotoRoute(page:URL):ArticlePhotoRoute|null{
  // Reject conflicting or unrecognised query selectors. For exact article
  // paths strip only selectors already reviewed as navigation/tracking.
  const normalized=normalizePrivateImportRequestUrl(page.href);
  const target=normalized?new URL(normalized):page;
  const zalando=zalandoArticleSku(page);
  if(zalando)return {retailer:"zalando",article:normalized&&!target.search?zalando:null};
  const mango=mangoArticle(page);
  if(mango)return {retailer:"mango",article:normalized&&!target.search?mango:null};
  const adidas=adidasProductArticle(page);
  if(adidas)return {retailer:"adidas",article:normalized&&!target.search?adidas:null};
  const selectedRoute=selectedRetailerRoute(page);
  if(selectedRoute){
    const selected=normalized?selectedRetailerArticle(target):null;
    return {retailer:selectedRoute.retailer,article:selected?.article??null,parent:selectedRoute.style,market:selectedRoute.market};
  }
  const extra=extraArticle(page);
  if(extra)return {...extra,article:normalized&&!target.search?extra.article:null};
  const nb=nbRoute(target);
  return nb&&{...nb,article:normalized?nb.article:null};
}
// Exact link declarations must agree. A matching offer never excuses a
// conflicting structured product URL. A Zalando full SKU can establish
// identity when there is no explicit link; exact Mango/adidas article codes
// may do likewise. New Balance requires a matching explicit selected URL.
export function observedArticleRelation(links:readonly unknown[],sku:unknown,page:URL,route:ArticlePhotoRoute):"exact"|"unrelated"{
  if(!route.article)return "unrelated";
  const isExtra=!(["mango","adidas","newbalance","zalando"] as readonly string[]).includes(route.retailer);
  const shape=route.retailer==="mango"?/^\d{8}-\d{2}$/:route.retailer==="adidas"?/^(?:[a-z]\d{5}|[a-z]{2}\d{4})$/i:route.retailer==="newbalance"?/^(?:U|ML|WL)574[A-Z0-9]{2,5}$/i:/^[a-z0-9]{9}-[a-z0-9]{3}$/i;
  const fullSku=isExtra?extraSku(route.retailer as ExtraRetailer,sku):typeof sku==="string"&&shape.test(sku.trim())?sku.trim().toUpperCase():null;
  // The explicitly matched Product URL still has to prove the whole selected
  // article. A matching parent SKU is not enough on its own.
  const parent=route.parent??((route.retailer==="only"||route.retailer==="converse")?route.article.split("_")[0]:null);
  if(fullSku&&fullSku!==route.article&&fullSku!==parent)return "unrelated";
  const explicit=links.filter(link=>link!==undefined&&link!==null&&link!=="");
  if(explicit.length)return explicit.every(link=>productLinkRelation([link],page)==="exact")?"exact":"unrelated";
  return !isExtra&&route.retailer!=="newbalance"&&fullSku===route.article?"exact":"unrelated";
}

const boundedDimension=(value:string|null):number|null=>value!==null&&/^[1-9]\d{0,3}$/.test(value)&&Number(value)<=5760?Number(value):null;
export function isZalandoPublishedMedia(url:URL):boolean{
  return /^img0[1-5]\.ztat\.net$/.test(url.hostname)&&url.pathname.startsWith("/article/spp-media-p1/");
}
export function zalandoPublishedPhoto(url:URL):ArticlePhoto|null{
  if(!safe(url)||!isZalandoPublishedMedia(url)||!/^\/article\/spp-media-p1\/[a-f0-9]{32}\/[a-f0-9]{32}\.jpg$/i.test(url.pathname))return null;
  const keys=[...url.searchParams.keys()];
  if(keys.some(key=>!["imwidth","filter"].includes(key)||url.searchParams.getAll(key).length!==1))return null;
  const filter=url.searchParams.get("filter");
  if(filter!==null&&filter!=="packshot")return null;
  const raw=url.searchParams.get("imwidth"),width=boundedDimension(raw);
  if(raw!==null&&width===null)return null;
  return {key:url.origin+url.pathname+(filter?"?filter=packshot":""),width,height:null,packshot:filter==="packshot"};
}
export function mangoPublishedPhoto(url:URL):(ArticlePhoto&{article:string})|null{
  if(!safe(url)||url.hostname!=="media.mango.com")return null;
  const match=url.pathname.match(/^\/is\/image\/punto\/(\d{8}-\d{2})-(\d{3})$/);
  const width=boundedDimension(url.searchParams.get("wid"));
  if(!match||width===null||[...url.searchParams.keys()].length!==1||url.searchParams.getAll("wid").length!==1)return null;
  return {article:match[1],key:url.origin+url.pathname,width,height:null,packshot:false};
}
export function isNewBalancePublishedMedia(url:URL):boolean{
  return url.hostname==="nb.scene7.com"&&url.pathname.startsWith("/is/image/NB/");
}
export function newBalancePublishedPhoto(url:URL):(ArticlePhoto&{article:string})|null{
  if(!safe(url)||!isNewBalancePublishedMedia(url))return null;
  const match=url.pathname.match(/^\/is\/image\/NB\/((?:u|ml|wl)574[a-z0-9]{2,5})_nb_(02|03|05)_i$/);
  const keys=[...url.searchParams.keys()];
  if(!match||keys.length!==3||keys.some(key=>!["$pdpflexf2$","hei","wid"].includes(key)||url.searchParams.getAll(key).length!==1)||
    url.searchParams.get("$pdpflexf2$")!=="")return null;
  const width=boundedDimension(url.searchParams.get("wid")),height=boundedDimension(url.searchParams.get("hei"));
  if(width===null||height===null||width!==height)return null;
  return {article:match[1].toUpperCase(),key:url.origin+url.pathname+"?$pdpflexf2$",width,height,packshot:false};
}
export function observedArticlePhoto(url:URL,route:ArticlePhotoRoute):ArticlePhoto|null{
  if(!route.article)return null;
  if(route.retailer==="zalando")return zalandoPublishedPhoto(url);
  if(!(["mango","adidas","newbalance"] as readonly string[]).includes(route.retailer)){
    const extra=extraPublishedAsset(url);
    const expected=route.retailer==="only"||route.retailer==="converse"?route.article.split("_")[0]:route.article;
    return extra?.retailer===route.retailer&&extra.article===expected&&(route.retailer!=="lacoste"||extra.market===route.market)?extra:null;
  }
  const asset=route.retailer==="mango"?mangoPublishedPhoto(url):route.retailer==="adidas"?adidasPhotoAsset(url):newBalancePublishedPhoto(url);
  return asset?.article===route.article?asset:null;
}
export function eligibleArticlePhoto(asset:ArticlePhoto):boolean{
  if(asset.width!==null&&asset.width<MIN_PHOTO_SHORT_SIDE)return false;
  if(asset.height!==null&&asset.height<MIN_PHOTO_SHORT_SIDE)return false;
  return asset.width===null||asset.height===null||Math.max(asset.width,asset.height)>=MIN_PHOTO_LONG_SIDE;
}
