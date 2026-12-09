// Observed current Belgian footwear storefronts. Retain the entire colour
// article, the published asset version and the view; never generate URLs.
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash;
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
export function vansArticle(page:URL):string|null{
  if(!safe(page)||root(page)!=="vans.com")return null;
  return page.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{2,180}-(VN[A-Z0-9]{9})\/?$/i)?.[1]?.toUpperCase()??null;
}
export function timberlandArticle(page:URL):string|null{
  if(!safe(page)||root(page)!=="timberland.com")return null;
  return page.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{1,80}-\d{5,6}\/[a-z0-9][a-z0-9-]{2,180}-(TB[A-Z0-9]{9})\/?$/i)?.[1]?.toUpperCase()??null;
}
export function snipesArticle(page:URL):string|null{
  if(!safe(page)||root(page)!=="snipes.com")return null;
  return page.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{2,180}-(\d{5,6})\/?$/i)?.[1]??null;
}
// SNIPES sells clothing as well. Limit opaque model-title category evidence
// to the individually audited articles, not the entire product route.
export function snipesFootwearArticle(page:URL):boolean{
  const article=snipesArticle(page);
  return !!article&&["93975","23160","103439","32764"].includes(article);
}
export const footwearMediaHost=(url:URL)=>["assets.vans.eu","assets.timberland.eu"].includes(url.hostname);
export function footwearMediaAsset(url:URL){
  if(!safe(url)||!footwearMediaHost(url)||url.search)return null;
  const m=url.pathname.match(/^\/images\/t_img\/([^/]+)\/(dpr_2\.0\/)?(v\d{10})\/((?:VN|TB)[A-Z0-9]{9})-(HERO|ALT\d{1,2})\/([A-Za-z0-9-]{3,220})\.(jpg|png)$/);
  if(!m||!m[6].endsWith("-"+m[5]))return null;
  let transform:string;try{transform=decodeURIComponent(m[1]);}catch{return null;}
  const vans=url.hostname==="assets.vans.eu";
  if(vans?!(m[4].startsWith("VN")&&m[7]==="jpg"):!(m[4].startsWith("TB")&&m[7]==="png"))return null;
  let width:number;
  // Only the literal, observed published transforms. The declared DPR is
  // not proof of actual dimensions; the importer still checks the bytes.
  if(vans){
    if(transform==="c_fill,g_center,f_auto,h_2500,w_2000"&&!m[2])width=2000;
    else if(transform==="c_fill,g_center,f_auto,h_815,e_unsharp_mask:100,w_652"&&m[2])width=1304;
    else if(transform==="c_fill,g_center,f_auto,h_70,e_unsharp_mask:100,w_56"&&m[2])width=112;
    else return null;
  }else{
    if(transform==="f_auto,h_1300,e_sharpen:60,w_1300"&&m[2])width=2600;
    else if(transform==="f_auto,h_650,e_sharpen:60,w_650"&&m[2])width=1300;
    else return null;
  }
  return {article:m[4],version:m[3],view:m[5],key:url.origin+"/"+m[3]+"/"+m[4]+"-"+m[5]+"/"+m[6]+"."+m[7],width,cropped:false,thumbnail:width<600};
}
export function footwearPageAsset(url:URL,page:URL){
  const asset=footwearMediaAsset(url);
  if(!asset)return null;
  const article=url.hostname==="assets.vans.eu"?vansArticle(page):timberlandArticle(page);
  return article===asset.article?asset:null;
}
export function footwearPhotoLabel(url:URL,page:URL):string{
  const asset=footwearPageAsset(url,page);
  // Individually inspected Timberland gallery images only. Keep the
  // observed asset version as well as article and view in this evidence.
  if(!asset||asset.article!=="TB110061713")return "";
  if(asset.view==="ALT4"&&asset.version==="v1712583859")return "product only front view (angled)";
  if(asset.view==="ALT2"&&asset.version==="v1712583807")return "product only top view";
  return "";
}
