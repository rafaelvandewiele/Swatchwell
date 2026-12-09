import {dieselArticlePath,newBalanceSelection} from "./fashion-article.ts";
export type PublishedArticlePhoto={key:string;article:string;view:string;width:number|null};
export function dieselMediaPath(url:URL):boolean{
  return url.hostname==="be.diesel.com"&&url.pathname.includes("/on/demandware.static/-/Sites-diesel-master-catalog/");
}
// Keep the full published cache path, article, view and quality. Unknown
// source dimensions are checked against the actual encoded bytes on fetch.
export function dieselPhotoAsset(url:URL):PublishedArticlePhoto|null{
  if(!dieselMediaPath(url)||url.protocol!=="https:"||url.username||url.password||url.port||url.hash||url.search!=="?q=80")return null;
  const match=url.pathname.match(/^(?:\/dw\/image\/v2\/BBLG_PRD)?(\/on\/demandware\.static\/-\/Sites-diesel-master-catalog\/default\/dw[a-f0-9]{8}\/images\/large\/([A-Z]\d{5})_([A-Z0-9]{5})_([A-Z0-9]{2,3})_([ACDEFIR])\.jpg)$/);
  return match?{key:url.origin+match[1]+url.search,article:match[2]+match[3]+match[4],view:match[5],width:null}:null;
}
export function dieselPagePhotoAsset(url:URL,page:URL):PublishedArticlePhoto|null{
  const article=dieselArticlePath(page)?.split("/").pop();
  if(!article||[...page.searchParams.keys()].some(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)))return null;
  const asset=dieselPhotoAsset(url);
  return asset?.article===article?asset:null;
}
export function newBalanceMediaPath(url:URL):boolean{
  return url.hostname==="nb.scene7.com"&&url.pathname.startsWith("/is/image/NB/");
}
export function newBalancePhotoAsset(url:URL):PublishedArticlePhoto|null{
  if(!newBalanceMediaPath(url)||url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const match=url.pathname.match(/^\/is\/image\/NB\/((?:u|ml|wl)574[a-z0-9]{2,5})_nb_(02|03|05)_i$/);
  const keys=[...url.searchParams.keys()];
  if(!match||keys.length!==3||keys.some(key=>url.searchParams.getAll(key).length!==1||!["$pdpflexf2$","hei","wid"].includes(key))||url.searchParams.get("$pdpflexf2$")!=="")return null;
  const w=url.searchParams.get("wid")??"",h=url.searchParams.get("hei")??"";
  if(w!==h||!/^\d{2,4}$/.test(w)||Number(w)<1||Number(w)>5760)return null;
  return {key:url.origin+url.pathname+"?$pdpflexf2$=",article:match[1].toUpperCase(),view:match[2],width:Number(w)};
}
export function newBalancePagePhotoAsset(url:URL,page:URL):PublishedArticlePhoto|null{
  const style=newBalanceSelection(page)?.style,asset=newBalancePhotoAsset(url);
  return style&&asset?.article===style?asset:null;
}
