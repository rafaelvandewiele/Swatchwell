// Exact observed model/article routes for local hints. The readable
// article/category path is not a product response or a confirmed colour.
type ModelHint={name:string;category:"Shirts"|"Polo shirts"|"Shoes";brand?:string};
const nav=/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?)$/i;
export function observedModelLinkHint(url:URL):ModelHint|null{
  const host=url.hostname.replace(/^www\./,""),path=url.pathname;
  if(url.protocol!=="https:"||url.username||url.password||url.port||path.length>500||
     /%(?:2f|5c|00|2e)/i.test(path)||path.split("/").some(part=>nav.test(part)))return null;
  // The documented marketplace IDs are specifically shoes. Do not infer
  // a category from another opaque product ID or assign the shop as brand.
  const jd=host==="jdsports.be"?path.match(/^\/product\/([a-z0-9][a-z0-9-]{2,180})\/(19731663|19706482)_jdsportsbe\/?$/i):null;
  if(jd)return {name:jd[1].replace(/-/g," "),category:"Shoes"};
  const snipes=host==="snipes.com"?path.match(/^\/(?:nl|fr)-be\/p\/([a-z0-9][a-z0-9-]{2,180})-(93975|23160|103439|32764)\/?$/i):null;
  if(snipes)return {name:snipes[1].replace(/-/g," "),category:"Shoes"};
  // Only the observed Arizona EVA shoe family. Distinct terminal colour IDs
  // remain part of the source URL, not a numeric-to-colour lookup.
  const birkenstock=host==="birkenstock.com"?path.match(/^\/be-nl\/arizona-eva\/(?:arizona-eva|arizonaeva)-eva-0-eva-u_\d{3,5}\.html$/i):null;
  if(birkenstock)return {name:"Arizona EVA",category:"Shoes",brand:"Birkenstock"};
  const nb=host==="newbalance.be"?path.match(/^\/(?:fr|nl|en)\/pd\/574\/((?:U|ML|WL)574)(?:V2-\d{5}|[A-Z0-9]{2,5}-[A-Z]{1,2}-\d{2,3})\.html$/):null;
  if(nb)return {name:"574",category:"Shoes",brand:"New Balance"};
  // Exact colour-specific Lacoste polo routes, not other opaque categories.
  const lacoste=host==="lacoste.com"?path.match(/^\/(?:be\/(?:nl|fr)|nl)\/lacoste\/(?:[a-z0-9][a-z0-9-]{0,80}\/){1,6}polos\/short-sleeves\/([a-z]{1,2}\d{4})-00(?:-([a-z0-9]{3,4}))?\.html$/i):null;
  if(lacoste){
    const query=url.searchParams.get("color");
    const keys:string[]=[];url.searchParams.forEach((_value,key)=>keys.push(key));
    if(keys.some(key=>key!=="color")||url.searchParams.getAll("color").length>1||
       query!==null&&!/^[a-z0-9]{3,4}$/i.test(query)||lacoste[2]&&query!==null&&lacoste[2].toUpperCase()!==query.toUpperCase()||
       !lacoste[2]&&!query)return null;
    return {name:lacoste[1].toUpperCase()+" polo shirt",category:"Polo shirts",brand:"Lacoste"};
  }
  // Individually documented Fred Perry model; other "shirt" products may
  // be ordinary woven shirts and are not assumed to be polos.
  const fred=host==="fredperry.com"?path.match(/^\/eu\/men\/the-fred-perry-shirt\/(m3600)-\1-[a-z0-9]{3}\.html$/i):null;
  if(fred)return {name:"M3600 Fred Perry shirt",category:"Polo shirts",brand:"Fred Perry"};
  // G-STAR's exact breadcrumb names the garment category, not its style.
  const gstar=host==="g-star.com"?path.match(/^\/nl_be\/shop\/(?:heren|dames)\/overhemden\/([a-z]\d{5}-[a-z0-9]{4}-[a-z0-9]{4})\/?$/i):null;
  if(gstar)return {name:"G-STAR "+gstar[1].toUpperCase(),category:"Shirts",brand:"G-STAR"};
  // Only individually documented OLYMP shirt article IDs, not every code.
  const olymp=host==="olymp.com"?path.match(/^\/(?:be_nl|be_en|nl_nl)\/(?:[a-z0-9][a-z0-9-]{0,100}\/){0,6}p\/(78860500|11802410)\/?$/i):null;
  if(olymp)return {name:"OLYMP "+olymp[1],category:"Shirts",brand:"OLYMP"};
  return null;
}
