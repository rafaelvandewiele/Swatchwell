// Local suggestions for observed catalogue URL shapes. These are never a
// network allowlist, a confirmed product response, or a source of photos.
// Marketplaces must not acquire the retailer's name as the garment brand.
type CatalogHint = { slug:string;brand?:string;category?:"Shoes" };
const routes:readonly [string,RegExp,string?][]=[
  ["primark.com",/^\/(?:nl|fr)-be\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{12}\/?$/i],
  ["reserved.com",/^\/be\/(?:nl|fr)\/([a-z0-9][a-z0-9-]{2,180})-\d{3}[a-z0-9]{2}-[a-z0-9]{3}\/?$/i,"Reserved"],
  ["calvinklein.be",/^\/([a-z0-9][a-z0-9-]{2,180})-lv\d{3}[a-z]{2}\d{3}[a-z0-9]{3}\/?$/i],
  ["stradivarius.com",/^\/be\/([a-z0-9][a-z0-9-]{2,180})-l\d{8}\/?$/i,"Stradivarius"],
  ["castiron.pme-legend.com",/^\/(?:nl|be)\/nl\/([a-z0-9][a-z0-9-]{2,180})-csis?(?:\d{5}|\d{7})-\d{3,4}\/?$/i,"Cast Iron"],
  ["vanguard.pme-legend.com",/^\/(?:nl|be)\/nl\/([a-z0-9][a-z0-9-]{2,180})-vsis?(?:\d{5}|\d{7})-\d{3,4}\/?$/i,"Vanguard"],
  ["thenorthface.com",/^\/(?:nl|fr)-be\/p\/[a-z0-9-]{1,80}-\d{6}\/([a-z0-9][a-z0-9-]{2,180})-NF0A[A-Z0-9]{4}\/?$/i,"The North Face"],
  ["columbiasportswear.be",/^\/NLBE\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{7}\.html$/i,"Columbia"],
  ["kiabi.be",/^\/nl\/([a-z0-9][a-z0-9-]{2,180})_P\d{6,9}C\d{6,9}$/],
  ["clarks.com",/^\/en-(?:be|nl|de|fr|ie)\/([a-z0-9][a-z0-9-]{2,180})\/\d{8}-p\/?$/i,"Clarks"],
  ["vans.com",/^\/(?:nl|fr)-be\/p\/([a-z0-9][a-z0-9-]{2,180})-VN[A-Z0-9]{9}\/?$/i,"Vans"],
  ["timberland.com",/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{1,80}-\d{5,6}\/([a-z0-9][a-z0-9-]{2,180})-TB[A-Z0-9]{9}\/?$/i,"Timberland"],
  ["hackett.com",/^\/eu\/en_(?:be|lu|ie|at)\/pd\/([a-z0-9][a-z0-9-]{2,180})-HM\d{6,7}(?:\d{3})?\.html$/,"Hackett London"],
  ["brooksbrothers.eu",/^\/en-(?:be|nl|ie|gr|hr|ro|gb)\/men\/clothing\/casual-shirts\/([a-z0-9][a-z0-9-]{2,180})-\d{10}US\d{9}\.html$/,"Brooks Brothers"],
  ["sarenza.com",/^\/be\/nl\/([a-z0-9][a-z0-9-]{2,180})\/PCID_\d{6,9}\.html$/],
  ["sinsay.com",/^\/de\/de\/([a-z0-9][a-z0-9-]{2,180})-[a-z0-9]{5}-[a-z0-9]{3}\/?$/i,"Sinsay"],
  ["peek-cloppenburg.de",/^\/de\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{7}\/?$/i],
  ["inno.be",/^\/(?:nl|fr)\/([a-z0-9][a-z0-9-]{2,180})\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.html$/i],
];
export function catalogLinkHint(url:URL):CatalogHint|undefined{
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return undefined;
  const host=url.hostname.replace(/^www\./,""),path=url.pathname;
  // These two marketplaces sell clothing too. Only the individually
  // documented footwear IDs may imply Shoes from an opaque model title.
  const jd=host==="jdsports.be"?path.match(/^\/product\/([a-z0-9][a-z0-9-]{2,180})\/(\d{8})_jdsportsbe\/?$/i):null;
  if(jd)return {slug:jd[1],category:["19731663","19706482"].includes(jd[2])?"Shoes":undefined};
  const snipes=host==="snipes.com"?path.match(/^\/(?:nl|fr)-be\/p\/([a-z0-9][a-z0-9-]{2,180})-(\d{5,6})\/?$/i):null;
  if(snipes)return {slug:snipes[1],category:["93975","23160","103439","32764"].includes(snipes[2])?"Shoes":undefined};
  for(const [domain,rule,brand] of routes){
    // These Just Brands storefronts are exact subdomains, not www aliases.
    if(host!==domain||domain.endsWith(".pme-legend.com")&&url.hostname!==domain)continue;
    const match=path.match(rule);
    if(match)return {slug:match[1],brand};
  }
  return undefined;
}
