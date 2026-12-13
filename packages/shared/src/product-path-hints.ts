// Observed, retailer-specific product paths for LOCAL suggestions only.
// These routes do not permit any network request, photo retrieval or automatic
// import; those use the separate release gate and exact provider evidence.
// Each rule has a matching documented product-link regression fixture.
type PathHint = {slug:string;brand?:string;opaqueColour?:boolean};
type Route = {hosts:readonly string[];pattern:RegExp;brand?:string;opaqueColour?:boolean};
const routes:readonly Route[] = [
  // Nike: published product links use a route token and exact article/colour ID.
  {hosts:["nike.com"],pattern:/^\/[a-z]{2}(?:-[a-z]{2})?\/t\/([a-z0-9-]{3,180})-[a-z0-9]{6,12}\/[a-z]{2}\d{4}-\d{3}\/?$/i,opaqueColour:true},
  // Ralph Lauren
  {hosts:["ralphlauren.be","ralphlauren.nl","ralphlauren.eu","ralphlauren.com"],pattern:/^\/[a-z]{2}(?:-[a-z]{2})?\/([a-z0-9-]{3,180})-\d{6,10}\.html$/i,brand:"Ralph Lauren"},
  // Jack & Jones
  {hosts:["jackjones.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/product\/\d{8}_\d{1,8}_\d{5,10}\/([a-z0-9-]{3,180})\/?$/i,brand:"Jack & Jones",opaqueColour:true},
  // Selected
  {hosts:["selected.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/p\/([a-z0-9-]{3,180})\/\d{8}_[a-z0-9]{2,40}(?:_\d{5,10})?\/?$/i,brand:"Selected",opaqueColour:true},
  // VILA
  {hosts:["vila.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/([a-z0-9-]{3,180})-(?:\d{8}_[a-z0-9]{2,40}(?:_\d{5,10})?|\d{13})\.html$/i,brand:"VILA",opaqueColour:true},
  // PIECES
  {hosts:["pieces.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/([a-z0-9-]{3,180})-(?:\d{8}_[a-z0-9]{2,40}(?:_\d{5,10})?|\d{13})\.html$/i,brand:"PIECES",opaqueColour:true},
  // JBC
  {hosts:["jbc.be"],pattern:/^\/[a-z]{2}-[a-z]{2}\/(?:[a-z0-9-]{1,60}\/){1,6}([a-z0-9-]{3,180})\/\d{6}[a-z]{3}\.html$/i,opaqueColour:true},
  // ASOS
  {hosts:["asos.com"],pattern:/^\/[a-z]{2}(?:-[a-z]{2})?\/[a-z0-9-]{1,80}\/([a-z0-9-]{3,180})\/prd\/\d{6,12}\/?$/i},
  // CKS
  {hosts:["cks-fashion.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/([a-z0-9-]{3,180})-\d{6}[a-z]{3}\.html$/i,brand:"CKS",opaqueColour:true},
  // Veritas
  {hosts:["veritas.be"],pattern:/^\/[a-z]{2}_[a-z]{2}\/([a-z0-9-]{3,180})-\d{12}-[a-z]\d{2,4}\/?$/i,opaqueColour:true},
  // C&A
  {hosts:["c-and-a.com"],pattern:/^\/[a-z]{2}\/[a-z]{2}\/shop\/([a-z0-9-]{3,180})-\d{7,10}\/\d{1,4}\/?$/i,opaqueColour:true},
  // GANT
  {hosts:["gant.be","gant.nl","gant.com"],pattern:/^\/(?:[a-z]{2}-[a-z]{2}\/)?p\/([a-z0-9-]{3,180})\/\d{7,10}-\d{1,5}\/?$/i,brand:"GANT"},
  // Superdry
  {hosts:["superdry.be","superdry.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/(?:[a-z0-9-]{1,60}\/){1,5}([a-z0-9-]{3,180})-\d{6,10}\.html$/i,brand:"Superdry"},
  // BOSS / HUGO
  {hosts:["hugoboss.com"],pattern:/^\/[a-z]{2}(?:\/[a-z]{2})?\/([a-z0-9-]{3,180})\/hbeu\d{8}_\d{3}\.html$/i,opaqueColour:true},
  // ETERNA
  {hosts:["eterna.de"],pattern:/^\/([a-z0-9-]{3,180})-\d{4}[a-z][a-z0-9]{3}(?:\d{3})?\d{2}\/?$/i,brand:"ETERNA"},
  // Boggi Milano
  {hosts:["boggi.com"],pattern:/^\/[a-z]{2}_[a-z]{2}\/([a-z0-9-]{3,180})-[a-z]{2}\d{2}[a-z]\d{4}\.html$/i,brand:"Boggi Milano",opaqueColour:true},
  // Carhartt WIP
  {hosts:["carhartt-wip.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/p\/([a-z0-9-]{3,180})-\d{3,8}\/?$/i,brand:"Carhartt WIP",opaqueColour:true},
  // Bel&Bo
  {hosts:["bel-bo.be"],pattern:/^\/[a-z]{2}\/([a-z0-9-]{3,180})-\d{7,10}\.html$/i},
  // e5
  {hosts:["e5.be","e5mode.be"],pattern:/^\/[a-z]{2}\/([a-z0-9-]{3,180})-\d{8}-\d{7}\/?$/i,opaqueColour:true},
  // A.S.Adventure
  {hosts:["asadventure.com"],pattern:/^\/[a-z]{2}\/p\/([a-z0-9-]{3,180})-\d{8}-[a-z0-9]{8,18}\.html$/i,opaqueColour:true},
  // Marks & Spencer
  {hosts:["marksandspencer.com"],pattern:/^\/([a-z0-9-]{3,180})\/p\/clp\d{8,10}\/?$/i,brand:"Marks & Spencer"},
];

export function observedProductPathHint(host:string,path:string):PathHint|null{
  // Reject account/navigation segments even when the tail resembles an article.
  if(path.length>500||/%(?:2f|5c|00|2e)/i.test(path)||
     path.split("/").some(part=>/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?)$/i.test(part)))return null;
  for(const route of routes){
    if(!route.hosts.includes(host))continue;
    const slug=path.match(route.pattern)?.[1];
    if(slug)return {slug,brand:route.brand,opaqueColour:route.opaqueColour};
  }
  return null;
}
