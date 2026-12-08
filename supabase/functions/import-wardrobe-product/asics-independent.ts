// Resolve a separate seller's published product using the exact manufacturer
// article AND colour code. Never infer a new ASICS asset URL.
export function asicsArticle(url:URL):string|null {
  if(url.protocol!=="https:"||!["asics.com","www.asics.com"].includes(url.hostname)||url.port||url.username||url.password||url.hash||url.search)return null;
  const match=url.pathname.match(/^\/[a-z]{2}\/[a-z]{2}-[a-z]{2}\/[a-z0-9][a-z0-9-]{1,160}\/p\/([0-9]{4}[a-z][0-9]{3}-[0-9]{3})\.html$/i);
  return match?match[1].toUpperCase():null;
}
const articlePattern=/^[0-9]{4}[A-Z][0-9]{3}-[0-9]{3}$/;
const root="https://www.notre-shop.com";
// Published with Style # 1203A609-115.
export function knownIndependentListing(article:string):URL|null {
  return article==="1203A609-115"?new URL(root+"/collections/asics-mens/products/gel-1130-sneaker-in-white-storm-cloud"):null;
}
// Shopify's documented Predictive Search API searches variant SKUs.
// Results are candidates only; the product response must prove identity.
export function independentSearchUrl(article:string):URL|null {
  if(!articlePattern.test(article))return null;
  const url=new URL(root+"/search/suggest.json");
  url.searchParams.set("q",article);
  url.searchParams.set("resources[type]","product");
  url.searchParams.set("resources[limit]","3");
  return url;
}
function object(v:unknown):Record<string,unknown>|null {
  return v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
}
function isAsics(v:unknown):boolean {return typeof v==="string"&&v.trim().toUpperCase()==="ASICS";}
export function uniqueIndependentListing(raw:unknown):URL|null {
  const products=object(object(object(raw)?.resources)?.results)?.products;
  if(!Array.isArray(products)||products.length<1||products.length>3)return null;
  const matches=new Set<string>();
  for(const entry of products){
    const p=object(entry);
    if(!p||!isAsics(p.vendor)||typeof p.handle!=="string"||!/^[a-z0-9][a-z0-9-]{0,180}$/.test(p.handle))continue;
    // Do not follow a search response's arbitrary URL.
    matches.add(p.handle);
  }
  return matches.size===1?new URL(root+"/products/"+[...matches][0]):null;
}
export function matchesAsicsArticle(raw:unknown,article:string):boolean {
  const p=object(raw);
  if(!articlePattern.test(article)||!p||!isAsics(p.vendor)||!Array.isArray(p.variants)||!p.variants.length||p.variants.length>250)return false;
  // Every size variant must prove the SAME manufacturer article and colour.
  return p.variants.every(value=>{
    const v=object(value);
    if(!v||typeof v.sku!=="string")return false;
    const sku=v.sku.trim().toUpperCase();
    return sku===article||(sku.startsWith(article+"-")&&/^\d{1,3}(?:\.\d{1,2})?$/.test(sku.slice(article.length+1)));
  });
}
