// Public PDP and image routes observed on 8 December 2026.
// Numeric view suffixes do not prove a model-free photo.
function pageHost(page:URL,root:string):boolean{
  return page.protocol==="https:"&&!page.username&&!page.password&&!page.port&&[root,"www."+root].includes(page.hostname);
}
export function nameitLegacyProductPath(page:URL):boolean{
  return pageHost(page,"nameit.com")&&
    /^\/nl-be\/(?:[a-z0-9][a-z0-9-]{0,100}\/){0,4}[a-z0-9-]{1,180}-\d{8}_[a-z0-9]{1,60}(?:_\d{6,8})?\.html$/i.test(page.pathname)&&
    !page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search)$/i.test(part));
}
export function bershkaProductPath(page:URL):boolean{
  return pageHost(page,"bershka.com")&&/^\/be\/nl\/[a-z0-9-]{3,180}-c0p\d{8,12}\.html$/i.test(page.pathname);
}
export function marcopoloProductPath(page:URL):boolean{
  return pageHost(page,"marc-o-polo.com")&&/^\/nl-be\/p\/[a-z0-9-]{3,180}-\d{10}_\d{4}\/?$/i.test(page.pathname);
}
export function onlyProductArticle(page:URL):string|null{
  if(!pageHost(page,"only.com"))return null;
  return page.pathname.match(/^\/nl-be\/product\/(\d{8})_\d{1,5}_\d{6,8}\/[a-z0-9-]{3,180}\/?$/i)?.[1]??null;
}
type OnlyPhotoAsset={article:string;family:string;key:string;width:number};
// Accept only the observed tenant and explicit thumbnail/main-image
// transforms. Never construct a larger rendition or drop the version hash.
export function onlyCdnAsset(url:URL):OnlyPhotoAsset|null{
  if(url.hostname!=="images.only.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const path=url.pathname.match(/^\/(\d{8})\/(\d{6,10})\/\d{3}\/[a-z0-9][a-z0-9-]{0,180}\.jpg$/i);
  if(!path)return null;
  const required=["bg-color","format","key","metadata","quality","v","width"];
  const keys=[...url.searchParams.keys()];
  if(keys.length!==required.length||required.some(key=>url.searchParams.getAll(key).length!==1))return null;
  if(url.searchParams.get("bg-color")!=="#f5f5f5"||url.searchParams.get("format")!=="auto"||url.searchParams.get("metadata")!=="c2p")return null;
  const preset=url.searchParams.get("key"),quality=url.searchParams.get("quality");
  if(!(preset==="productTile_slideShowThumbnail-DESKTOP"&&quality==="80"||preset==="productTile_mainImage-DESKTOP"&&quality==="90"))return null;
  const version=url.searchParams.get("v")??"",width=url.searchParams.get("width")??"";
  if(!/^[a-f0-9]{32}$/i.test(version)||!/^[1-9]\d{0,3}$/.test(width)||Number(width)>5760)return null;
  return {article:path[1],family:path[1]+"/"+path[2],key:url.origin+url.pathname+"?v="+version,width:Number(width)};
}
export function onlyPagePhotoAsset(url:URL,page:URL):OnlyPhotoAsset|null{
  const article=onlyProductArticle(page);
  if(!article||[...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  const photo=onlyCdnAsset(url);
  return photo?.article===article?photo:null;
}
// Only explicit images of an exact canonical product may anchor a new
// CDN candidate. Distinct opaque colour folders cannot be equated.
export function onlyProvenPhotoKeys(values:readonly string[],page:URL):Set<string>{
  const assets:OnlyPhotoAsset[]=[];
  for(const value of values){
    try{const asset=onlyPagePhotoAsset(new URL(value,page),page);if(asset)assets.push(asset);}catch{/* invalid URL */}
  }
  return new Set(new Set(assets.map(asset=>asset.family)).size===1?assets.map(asset=>asset.key):[]);
}

// LolaLiza publishes both product IDs and explicit colour-suffixed IDs in
// Belgian PDP slugs. Do not accept encoded path separators or category URLs.
export function lolaLizaProductPath(page:URL):boolean{
  return pageHost(page,"lolaliza.com")&&/^\/be-nl\/[a-z0-9][a-z0-9_-]{1,180}-\d{7,8}(?:_\d{4})?\.html$/i.test(page.pathname);
}

// Converse's /products/ paths are category pages, not individual shoes.
// Its observed French and US PDPs use /shop/p/<slug>/<SKU>[_size].html.
export function converseListingPath(page:URL):boolean{
  return pageHost(page,"converse.com")&&/^\/(?:fr\/|be\/(?:nl\/|fr\/)?|)?products(?:\/|$)/i.test(page.pathname);
}
export function converseProductSku(page:URL):string|null{
  if(!pageHost(page,"converse.com"))return null;
  return page.pathname.match(/^\/(?:fr\/|be\/(?:nl\/|fr\/)?|)?shop\/p\/[a-z0-9][a-z0-9-]{2,180}\/([a-z0-9]{5,12})(?:_\d{3})?\.html$/i)?.[1]?.toUpperCase()??null;
}
export function converseCatalogPath(url:URL):boolean{
  return pageHost(url,"converse.com")&&/\/Sites-cnv-master-catalog-we\//.test(url.pathname);
}
// Preserve the complete published Salesforce asset path, including its
// cache hash and view. Remove only the observed strip=false/sw rendition.
export function conversePhotoSource(url:URL,page:URL):URL|null{
  const sku=converseProductSku(page);
  if(!sku||!pageHost(url,"converse.com")||url.hash||
    [...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  const match=url.pathname.match(/^(\/dw\/image\/v2\/BJJF_PRD)?(\/on\/demandware\.static\/-\/Sites-cnv-master-catalog-we\/default\/dw[a-f0-9]{8}\/images\/([a-z])_(\d{2,3})\/([a-z0-9]{5,12})_([a-z])_(\d{2,3})X1\.jpg)$/i);
  if(!match||match[5].toUpperCase()!==sku||match[3].toLowerCase()!==match[6].toLowerCase()||match[4]!==match[7])return null;
  if(match[1]){
    const keys=[...url.searchParams.keys()];
    if(keys.length!==2||url.searchParams.getAll("strip").length!==1||url.searchParams.get("strip")!=="false"||url.searchParams.getAll("sw").length!==1||!(/^[1-9]\d{0,3}$/.test(url.searchParams.get("sw")??""))||Number(url.searchParams.get("sw"))>5760)return null;
  }else if(url.search)return null;
  return new URL(match[2],url.origin);
}
// Only these three views were individually observed as complete white shoes
// without a person. Do not extrapolate their view labels to other articles.
export function converseAuditedPhotoLabel(url:URL,page:URL):string{
  if(converseProductSku(page)!=="M7652C")return "";
  const asset=conversePhotoSource(url,page)?.pathname;
  if(!asset)return "";
  if(asset.endsWith("/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg")||asset.endsWith("/dw21b31ca9/images/a_08/M7652C_A_08X1.jpg"))return "product only side view";
  if(asset.endsWith("/dw6c727d8e/images/f_08/M7652C_F_08X1.jpg"))return "product only rear view";
  return "";
}

// Colour-specific article IDs observed on Belgian WE and HEMA product pages.
export function weFashionProductPath(page:URL):boolean{
  return pageHost(page,"wefashion.com")&&/^\/nl_BE\/[a-z0-9][a-z0-9-]{2,180}-\d{8}_\d{4}\.html$/i.test(page.pathname);
}
export function hemaProductPath(page:URL):boolean{
  return ["hema.com","hema.be","hema.nl"].some(root=>pageHost(page,root))&&
    /^\/nl-be\/(?:[a-z0-9][a-z0-9-]{0,80}\/){1,6}[a-z0-9][a-z0-9-]{2,180}-\d{8}\.html$/i.test(page.pathname)&&
    !page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search)$/i.test(part));
}

// Scoped Zalando media paths. Only imwidth is a rendition selector; preserve
// the complete opaque path and any observed packshot filter as content identity.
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
export function zalandoPhotoHint(url:URL):string{
  return zalandoPhotoAsset(url)&&url.searchParams.get("filter")==="packshot"?"packshot":"";
}

// Mango's current Belgian PDP publishes an exact eight-digit article and
// two-digit colour in the path. Do not infer identity from the slug alone.
export function mangoProductArticle(page:URL):string|null{
  if(page.hostname!=="shop.mango.com"||page.protocol!=="https:"||page.username||page.password||page.port)return null;
  const match=page.pathname.match(/^\/[a-z]{2}\/[a-z]{2}\/p\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}(\d{8})\/(\d{2})\/\d{2}\/?$/i);
  return match?match[1]+"-"+match[2]:null;
}
export function arketProductPath(page:URL):boolean{
  return pageHost(page,"arket.com")&&/^\/[a-z]{2}-[a-z]{2}\/product\/[a-z0-9][a-z0-9-]{2,180}-\d{10}\/?$/i.test(page.pathname);
}
export function decathlonProductPath(page:URL):boolean{
  return pageHost(page,"decathlon.be")&&/^\/(?:nl|fr)\/p\/[a-z0-9][a-z0-9-]{2,180}\/\d{5,8}\/c\d{1,5}m\d{7,9}\/?$/i.test(page.pathname);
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
// Individually published labels from the observed shirt gallery, not a
// claim of visual inspection or a universal numerical-view convention.
export function mangoPublishedPhotoLabel(url:URL,page:URL):string{
  const asset=mangoPagePhotoAsset(url,page);
  if(asset?.article!=="37017935-50")return "";
  return asset.view==="900"?"product only":asset.view==="004"?"detail photo":asset.view==="020"?"colour swatch":"";
}
