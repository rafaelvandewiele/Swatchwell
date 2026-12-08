import {birkenstockProductPath,fredPerryArticlePath} from "./fashion-article.ts";
const safe=(url:URL)=>url.protocol==="https:"&&!url.port&&!url.username&&!url.password&&!url.hash;
export function birkenstockMediaPath(url:URL):boolean{
  return ["birkenstock.com","www.birkenstock.com"].includes(url.hostname)&&url.pathname.includes("/Sites-master-catalog-emea/");
}
// The numeric media article is not the opaque product-page colour suffix.
// Require a page-anchored file in the parser; use its full published source
// identity and fit-box dimensions. Do not generate larger URLs.
export function birkenstockPhotoAsset(url:URL):{key:string;width:number|null;height:number|null}|null{
  if(!safe(url)||!birkenstockMediaPath(url))return null;
  const match=url.pathname.match(/^(\/dw\/image\/v2\/BLFX_PRD)?(\/on\/demandware\.static\/-\/Sites-master-catalog-emea\/default\/dw[a-f0-9]{8}\/(\d{6,7})\/\3(?:_[a-z0-9_-]{1,40})?\.jpg)$/i);
  if(!match)return null;
  const key=url.origin+match[2];
  if(!match[1])return url.search?null:{key,width:null,height:null};
  const names=[...url.searchParams.keys()];
  if(names.length!==4||names.some(name=>!["q","sm","sw","sh"].includes(name)||url.searchParams.getAll(name).length!==1)||url.searchParams.get("q")!=="65"||url.searchParams.get("sm")!=="fit")return null;
  const width=url.searchParams.get("sw")??"",height=url.searchParams.get("sh")??"";
  if(![width,height].every(value=>/^[1-9]\d{0,3}$/.test(value)&&Number(value)<=5760))return null;
  return {key,width:Number(width),height:Number(height)};
}
export function birkenstockPagePhotoAsset(url:URL,page:URL){
  return birkenstockProductPath(page)?birkenstockPhotoAsset(url):null;
}
export function birkenstockPublishedPhotoLabel(url:URL,page:URL):string{
  const asset=birkenstockPagePhotoAsset(url,page);
  // Individually inspected main image of the black Arizona EVA. The cache
  // path and product route must agree; do not label unrelated views.
  return page.pathname==="/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_3716.html"&&asset?.key.endsWith("/dw2ab0c457/129421/129421.jpg")?"product only": "";
}
export function fredPerryMediaPath(url:URL):boolean{
  return ["fredperry.com","www.fredperry.com"].includes(url.hostname)&&url.pathname.startsWith("/media/catalog/product/");
}
export function fredPerryPagePhotoAsset(url:URL,page:URL):{key:string;article:string;view:string;width:null}|null{
  const article=fredPerryArticlePath(page)?.split("/").pop();
  if(!article||!safe(url)||!fredPerryMediaPath(url)||url.search||[...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  const match=url.pathname.match(/^\/media\/catalog\/product\/(?:cache\/[a-f0-9]{32}\/)?([a-z])\/(\d)\/([a-z]\d{2,5})_([a-z0-9]{3})_([a-z0-9_-]{1,100})\.jpg$/i);
  if(!match||match[3].slice(0,1).toUpperCase()!==match[1].toUpperCase()||match[3][1]!==match[2]||(match[3]+"-"+match[4]).toUpperCase()!==article||/(?:^|[_-])(?:swatch|chip|detail|thumbnail)(?:[_-]|$)/i.test(match[5]))return null;
  return {key:url.origin+url.pathname,article,view:match[5],width:null};
}
export function fredPerryPublishedPhotoLabel(url:URL,page:URL):string{
  const asset=fredPerryPagePhotoAsset(url,page);
  // MOD1_FRONT was observed on the EU product listing. A model token
  // indicates on-body photography, not a standalone front.
  return asset&&/(?:^|_)MOD\d+(?:_|$)/i.test(asset.view)?"on model":"";
}
