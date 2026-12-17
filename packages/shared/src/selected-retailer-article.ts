// Pure Belgian product-selection contracts. Kept byte-identical in web/native
// shared code and Edge. No transport, catalogue discovery or rights grant.
export type SelectedRetailer="lacoste"|"thenorthface"|"columbia";
export type SelectedRoute={retailer:SelectedRetailer;style:string;market:string;path:string;embeddedColour:string|null};
export type SelectedArticle=SelectedRoute&{colour:string|null;article:string|null;colourKey:string;sizeKey:string|null};
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length<=500&&!/%(?:2f|5c|00|2e)/i.test(u.pathname)&&!u.pathname.split("/").some(s=>/^(?:account|cart|checkout|login|search|blog|wishlist)$/i.test(s));
export function selectedRetailerRoute(u:URL):SelectedRoute|null{
  if(!safe(u))return null;
  if(["lacoste.com","www.lacoste.com"].includes(u.hostname)){
    const m=u.pathname.match(/^(\/(?:be\/(nl|fr)|nl)\/lacoste\/(?:[a-z0-9][a-z0-9-]{0,80}\/){1,8})([a-z]{1,2}\d{4})-00(?:-([a-z0-9]{3,4}))?\.html$/i);
    if(m)return {retailer:"lacoste",style:m[3].toUpperCase(),market:m[2]?m[2].toLowerCase()+"_BE":"nl_NL",path:m[1]+m[3].toUpperCase()+"-00.html",embeddedColour:m[4]?.toUpperCase()??null};
  }
  if(["thenorthface.com","www.thenorthface.com"].includes(u.hostname)){
    const m=u.pathname.match(/^\/(nl|fr)-be\/p\/[a-z0-9-]{1,80}-\d{6}\/[a-z0-9][a-z0-9-]{2,180}-(NF0A[A-Z0-9]{4})\/?$/i);
    if(m)return {retailer:"thenorthface",style:m[2].toUpperCase(),market:m[1].toLowerCase()+"_BE",path:u.pathname.replace(/\/$/,""),embeddedColour:null};
  }
  if(["columbiasportswear.be","www.columbiasportswear.be"].includes(u.hostname)){
    const m=u.pathname.match(/^\/NLBE\/p\/[a-z0-9][a-z0-9-]{2,180}-(\d{7})\.html$/i);
    if(m)return {retailer:"columbia",style:m[1],market:"nl_BE",path:u.pathname,embeddedColour:null};
  }
  return null;
}
export function selectedRetailerArticle(u:URL):SelectedArticle|null{
  const route=selectedRetailerRoute(u);
  if(!route)return null;
  const colourKey=route.retailer==="columbia"?"dwvar_"+route.style+"_color":"color";
  const sizeKey=route.retailer==="columbia"?"dwvar_"+route.style+"_size":route.retailer==="lacoste"?"size":null;
  const keys:string[]=[];u.searchParams.forEach((_value,key)=>{if(!tracking.test(key))keys.push(key);});
  if(keys.some(key=>key!==colourKey&&key!==sizeKey||u.searchParams.getAll(key).length!==1))return null;
  const raw=u.searchParams.get(colourKey);
  const shape=route.retailer==="columbia"?/^\d{3}$/:route.retailer==="thenorthface"?/^[A-Z0-9]{3}$/:/^[a-z0-9]{3,4}$/i;
  if(raw!==null&&(!shape.test(raw)||route.embeddedColour&&route.embeddedColour!==raw.toUpperCase()))return null;
  const colour=route.embeddedColour??raw?.toUpperCase()??null;
  const size=sizeKey?u.searchParams.get(sizeKey):null;
  const sizes=route.retailer==="lacoste"?/^[1-9]\d{0,2}$/:/^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|[1-9]\d{0,2}(?:\.5)?)$/;
  if(size!==null&&(!colour||!sizes.test(size)))return null;
  const article=colour?route.style+(route.retailer==="thenorthface"?"":"_")+colour:null;
  return {...route,colour,article,colourKey,sizeKey};
}
export function invalidSelectedRetailer(u:URL):boolean{
  // Manual source retention strips fragments; they must not hide an invalid
  // selector before the validation is performed.
  const page=new URL(u.href);page.hash="";
  return !!selectedRetailerRoute(page)&&!selectedRetailerArticle(page);
}
export function selectedRetailerSizeNavigation(u:URL,key:string):boolean{
  const a=selectedRetailerArticle(u);
  return !!a?.article&&key===a.sizeKey&&u.searchParams.has(key);
}
// Comparison uses the exact selected article, never a default/parent style.
// This key is never used to rewrite a request or construct a new URL.
export function selectedRetailerComparisonPath(u:URL):string|null{
  const a=selectedRetailerArticle(u);
  return a?.article?a.path+"#article="+a.article:null;
}
export function selectedRetailerComparisonParameter(u:URL,key:string):boolean{
  const a=selectedRetailerArticle(u);
  return !!a?.article&&(key===a.colourKey||key===a.sizeKey);
}
export function selectedRetailerSku(retailer:SelectedRetailer,sku:unknown):string|null{
  if(typeof sku!=="string")return null;
  const s=sku.trim().toUpperCase();
  if(retailer==="lacoste"){
    const m=s.match(/^([A-Z]{1,2}\d{4})(?:(?:-00)?[-_]([A-Z0-9]{3,4})|-00)?$/);
    return m?m[1]+(m[2]?"_"+m[2]:""):null;
  }
  if(retailer==="thenorthface")return /^NF0A[A-Z0-9]{4}(?:[A-Z0-9]{3})?$/.test(s)?s:null;
  return /^\d{7}(?:[-_]\d{3})?$/.test(s)?s.replace("-","_"):null;
}
