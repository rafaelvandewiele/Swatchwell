// Observed Belgian Lee/Wrangler jeans routes carry a full colour article.
// Keep retailer and locale separate; only known merchandising navigation is ignored.
export function denimArticlePath(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||page.hash||!["eu.lee.com","eu.wrangler.com"].includes(page.hostname))return null;
  if(page.pathname.split("/").some(s=>/^(?:account|login|search|cart|checkout)$/i.test(s)))return null;
  const match=page.pathname.match(/^\/(be-nl)\/shop\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}[a-z0-9][a-z0-9-]{1,140}-jean-in-[a-z0-9][a-z0-9-]{0,80}-(\d{9})\.html$/i);
  return match?"/"+match[1].toLowerCase()+"/article/"+match[2]:null;
}
export function denimNavigation(url:URL,key:string):boolean{
  const values=url.searchParams.getAll(key);
  return key==="merchCategory"&&!!denimArticlePath(url)&&values.length===1&&/^(?:c\d{6}|slot)$/.test(values[0]);
}
export const denimMediaHost=(url:URL)=>["imageseu.lee.com","imageseu.wrangler.com"].includes(url.hostname);
export function denimMediaAsset(url:URL){
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash||!denimMediaHost(url))return null;
  const tenant=url.hostname==="imageseu.lee.com"?"EULee":"EUWrangler";
  const match=url.pathname.match(/^\/is\/image\/(EULee|EUWrangler)\/(\d{9})_(\d{1,2})$/);
  if(!match||match[1]!==tenant)return null;
  const keys=[...url.searchParams.keys()];
  const large="$PDP24-XXLARGE$",small="$PDP24-SMALL$";
  const preset=keys.includes(large)?large:small;
  if(url.searchParams.getAll(preset).length!==1||url.searchParams.get(preset)!=="")return null;
  if(preset===large?keys.length!==2||url.searchParams.get("fit")!=="crop":keys.length!==1)return null;
  return {article:match[2],view:match[3],key:url.origin+url.pathname,width:null,cropped:false,thumbnail:preset===small};
}
export function denimPageAsset(url:URL,page:URL){
  const expected=denimArticlePath(page),asset=denimMediaAsset(url);
  if(!expected||!asset||url.hostname!==page.hostname.replace("eu.","imageseu."))return null;
  return expected.endsWith("/"+asset.article)?asset:null;
}
