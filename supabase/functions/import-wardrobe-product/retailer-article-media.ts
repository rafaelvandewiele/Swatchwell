import { lacosteSelection } from "./lacoste-article.ts";
export type ArticlePhoto={key:string;width:number;article:string;view:string};
// Published Lacoste Salesforce/Imgix rendition. Preserve the full cache path
// and content policy. No other locale, rendition, colour or view is guessed.
export function lacostePhotoAsset(url:URL):ArticlePhoto|null{
  if(url.hostname!=="image1.lacoste.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const match=url.pathname.match(/^\/dw\/image\/v2\/AAQM_PRD\/on\/demandware\.static\/Sites-BE-Site\/Sites-master\/(nl_BE|fr_BE)\/dw[a-f0-9]{8}\/([a-z]{1,2}\d{4})_([a-z0-9]{3,4})_(\d{2,3})\.jpg$/i);
  if(!match||[...url.searchParams.keys()].length!==2||url.searchParams.getAll("impolicy").length!==1||url.searchParams.get("impolicy")!=="pctp"||url.searchParams.getAll("imwidth").length!==1)return null;
  const raw=url.searchParams.get("imwidth")??"";
  if(!/^[1-9]\d{0,3}$/.test(raw)||Number(raw)>5760)return null;
  return {key:url.origin+url.pathname+"?impolicy=pctp",width:Number(raw),article:match[2].toUpperCase()+"_"+match[3].toUpperCase(),view:match[4]};
}
export function lacostePagePhotoAsset(url:URL,page:URL):ArticlePhoto|null{
  const route=lacosteSelection(page),asset=lacostePhotoAsset(url);
  if(!route?.colour||!asset||asset.article!==route.model+"_"+route.colour)return null;
  const expected=route.prefix.toLowerCase().startsWith("/be/nl/")?"nl_BE":route.prefix.toLowerCase().startsWith("/be/fr/")?"fr_BE":null;
  return expected&&url.pathname.includes("/"+expected+"/")?asset:null;
}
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
