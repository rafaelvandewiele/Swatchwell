import {zalandoArticleSku,productLinkRelation,normalizePrivateImportRequestUrl,type ProductLinkRelation} from "./product-evidence.ts";

// Documented provider-specific article and published photo routes. No network calls.
export function zalandoMediaPath(url:URL):boolean{
  return /^img0[1-5]\.ztat\.net$/.test(url.hostname)&&url.pathname.startsWith("/article/spp-media-p1/");
}
export function zalandoPhotoAsset(url:URL):{key:string;width:number|null}|null{
  if(!zalandoMediaPath(url)||url.protocol!=="https:"||url.username||url.password||url.port||url.hash||
    !/^\/article\/spp-media-p1\/[a-f0-9]{32}\/[a-f0-9]{32}\.jpg$/i.test(url.pathname))return null;
  const keys=[...url.searchParams.keys()];
  if(keys.some(key=>!["imwidth","filter"].includes(key)||url.searchParams.getAll(key).length!==1))return null;
  const filter=url.searchParams.get("filter"),rawWidth=url.searchParams.get("imwidth");
  if(filter!==null&&filter!=="packshot")return null;
  if(rawWidth!==null&&(!/^[1-9]\d{0,3}$/.test(rawWidth)||Number(rawWidth)>5760))return null;
  const key=new URL(url.href);
  key.searchParams.delete("imwidth");
  return {key:key.href,width:rawWidth===null?null:Number(rawWidth)};
}

// A retailer-published packshot filter is a view hint, not visual proof.
// Only use it on an already accepted exact asset; explicit on-body labels
// still take precedence in the ordinary photo classifier.
export function mangoProductArticle(page:URL):string|null{
  if(page.hostname!=="shop.mango.com"||page.protocol!=="https:"||page.username||page.password||page.port)return null;
  const match=page.pathname.match(/^\/[a-z]{2}\/[a-z]{2}\/p\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}(\d{8})\/(\d{2})\/\d{2}\/?$/i);
  return match?match[1]+"-"+match[2]:null;
}
type MangoPhotoAsset={article:string;view:string;key:string;width:number};
// Retain the published width only. No synthesized URL, other colour or view.
export function mangoCdnAsset(url:URL):MangoPhotoAsset|null{
  if(url.hostname!=="media.mango.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const match=url.pathname.match(/^\/is\/image\/punto\/(\d{8}-\d{2})-(\d{3})$/);
  const width=url.searchParams.get("wid")??"";
  if(!match||[...url.searchParams.keys()].length!==1||url.searchParams.getAll("wid").length!==1||!/^[1-9]\d{0,3}$/.test(width)||Number(width)>5760)return null;
  return {article:match[1],view:match[2],key:url.origin+url.pathname,width:Number(width)};
}
export function mangoPagePhotoAsset(url:URL,page:URL):MangoPhotoAsset|null{
  const article=mangoProductArticle(page);
  if(!article||[...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  const asset=mangoCdnAsset(url);
  return asset?.article===article?asset:null;
}
type ArticlePhoto={key:string;width:number;article:string;view:string};
export function adidasProductArticle(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||!/^(?:www\.)?adidas\.(?:be|nl|com)$/.test(page.hostname))return null;
  return page.pathname.match(/^\/(?:nl|fr|en|de)\/[a-z0-9][a-z0-9-]{2,180}\/((?:[a-z]\d{5}|[a-z]{2}\d{4}))\.html$/i)?.[1]?.toUpperCase()??null;
}
// The official product page publishes a width transformation and opaque
// directory. Never synthesize a larger URL or equate two view directories.
export function adidasPhotoAsset(url:URL):ArticlePhoto|null{
  if(url.hostname!=="assets.adidas.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash||url.search)return null;
  const parts=url.pathname.split("/");
  if(parts.length!==5||parts[1]!=="images"||!/^\w{32}_\d{4}$/.test(parts[3])||!(/^[a-f0-9]{32}_\d{4}$/i.test(parts[3])))return null;
  let transform:string;
  try{transform=decodeURIComponent(parts[2]);}catch{return null;}
  const size=transform.match(/^w_([1-9]\d{0,3}),f_auto,q_auto$/);
  const file=parts[4].match(/^[a-z0-9_-]{1,180}_((?:[a-z]\d{5}|[a-z]{2}\d{4}))_(\d{2})(?:_\d{2})?_standard(?:_hover)?\.jpg$/i);
  if(!size||Number(size[1])>5760||!file)return null;
  return {key:url.origin+"/images/f_auto,q_auto/"+parts[3]+"/"+parts[4],width:Number(size[1]),article:file[1].toUpperCase(),view:file[2]};
}
export function adidasPagePhotoAsset(url:URL,page:URL):ArticlePhoto|null{
  const article=adidasProductArticle(page),asset=adidasPhotoAsset(url);
  if(!article||[...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  return asset?.article===article?asset:null;
}

export function priorityStoreArticle(page:URL,retailer:string|undefined):string|null{
  return retailer==="mango"?mangoProductArticle(page):retailer==="adidas"?adidasProductArticle(page):retailer==="zalando"?zalandoArticleSku(page):null;
}
export function priorityStorePhoto(url:URL,page:URL,retailer:string|undefined):{key:string;width:number|null}|null{
  if(retailer==="mango")return mangoPagePhotoAsset(url,page);
  if(retailer==="adidas")return adidasPagePhotoAsset(url,page);
  if(retailer==="zalando"&&zalandoArticleSku(page))return zalandoPhotoAsset(url);
  return null;
}
// A matching offer never excuses a conflicting Product URL or known SKU.
// Exact article-only metadata is accepted only with no remaining selector.
export function priorityStoreRelation(links:readonly unknown[],sku:unknown,page:URL,retailer:string):ProductLinkRelation{
  const article=priorityStoreArticle(page,retailer);
  if(!article)return "unrelated";
  const shape=retailer==="mango"?/^\d{8}-\d{2}$/:retailer==="adidas"?/^(?:[a-z]\d{5}|[a-z]{2}\d{4})$/i:/^[a-z0-9]{9}-[a-z0-9]{3}$/i;
  const actual=typeof sku==="string"&&shape.test(sku.trim())?sku.trim().toUpperCase():null;
  if(actual&&actual!==article.toUpperCase())return "unrelated";
  const explicit=links.filter(link=>link!==null&&link!==undefined&&link!=="");
  if(explicit.length)return explicit.every(link=>productLinkRelation([link],page)==="exact")?"exact":"unrelated";
  const normalized=normalizePrivateImportRequestUrl(page.href);
  return actual===article.toUpperCase()&&!!normalized&&!new URL(normalized).search?"exact":"unrelated";
}
