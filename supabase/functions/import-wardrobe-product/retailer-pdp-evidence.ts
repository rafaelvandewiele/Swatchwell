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
