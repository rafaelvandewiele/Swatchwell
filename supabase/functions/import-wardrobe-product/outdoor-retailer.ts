// Exact Belgian storefront and media routes observed in official catalogues.
// A style code alone is not a colour selection; never guess a default colour.
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash;
export function northFaceStyle(u:URL):string|null{
  if(!safe(u)||!["www.thenorthface.com","thenorthface.com"].includes(u.hostname))return null;
  return u.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9-]{1,80}-\d{6}\/[a-z0-9][a-z0-9-]{2,180}-(NF0A[A-Z0-9]{4})\/?$/i)?.[1]?.toUpperCase()??null;
}
export function northFaceArticle(u:URL):string|null{
  const style=northFaceStyle(u),colour=u.searchParams.get("color");
  if(!style||!colour||!/[A-Z0-9]{3}/.test(colour)||colour.length!==3||u.searchParams.getAll("color").length!==1)return null;
  if([...u.searchParams.keys()].some(k=>k!=="color"&&!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(k)))return null;
  return style+colour;
}
export const northFaceMediaHost=(u:URL)=>u.hostname==="assets.thenorthface.eu";
export function northFaceMediaAsset(u:URL){
  if(!safe(u)||!northFaceMediaHost(u)||u.search)return null;
  const m=u.pathname.match(/^\/images\/t_img\/([^/]+)\/(?:dpr_2\.0\/)?(v\d{10})\/(NF0A[A-Z0-9]{7})-(HERO|ALT\d{1,2})\/([A-Za-z0-9-]{3,220})\.jpg$/);
  if(!m||!m[5].endsWith("-"+m[4]))return null;
  let transform:string;try{transform=decodeURIComponent(m[1]);}catch{return null;}
  // Retain only the exact published portrait renditions, no invented crops.
  const large=transform==="c_fill,f_auto,h_2500,e_sharpen:60,w_2000"&&!u.pathname.includes("/dpr_2.0/");
  const small=transform==="c_fill,f_auto,h_625,e_sharpen:60,w_500"&&u.pathname.includes("/dpr_2.0/");
  if(!large&&!small)return null;
  return {article:m[3],key:u.origin+"/"+m[2]+"/"+m[3]+"-"+m[4]+"/"+m[5]+".jpg",width:large?2000:500,view:m[4],cropped:false,thumbnail:small};
}
export function northFacePageAsset(u:URL,page:URL){
  const article=northFaceArticle(page),asset=northFaceMediaAsset(u);
  return article&&asset?.article===article?asset:null;
}
export function jdSportsArticle(u:URL):string|null{
  if(!safe(u)||!["www.jdsports.be","jdsports.be"].includes(u.hostname))return null;
  return u.pathname.match(/^\/product\/[a-z0-9][a-z0-9-]{2,180}\/(\d{8})_jdsportsbe\/?$/i)?.[1]??null;
}
// Individually observed product codes only: other JD items can be clothing.
export function jdSportsFootwearArticle(u:URL):boolean{
  const article=jdSportsArticle(u);
  return article==="19731663"||article==="19706482";
}
