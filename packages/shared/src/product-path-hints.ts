import {storefrontPathHint} from "./storefront-selection.ts";
// Observed, retailer-specific product paths for LOCAL suggestions only.
// These routes do not permit any network request, photo retrieval or automatic
// import; those use the separate release gate and exact provider evidence.
// Each rule has a matching documented product-link regression fixture.
import {localShopPathHint,type LocalShopPathHint} from "./local-shop-paths.ts";
import {reviewedRetailerPathHint} from "./reviewed-retailer-paths.ts";
type PathHint = LocalShopPathHint;
type Route = {hosts:readonly string[];pattern:RegExp;brand?:string;opaqueColour?:boolean;articleEvidence?:boolean};
const routes:readonly Route[] = [
  // ABOUT YOU: the maker and product description are separate URL segments.
  // Never guess a garment brand from the marketplace's name.
  {hosts:["aboutyou.be","aboutyou.nl","aboutyou.de","aboutyou.com"],pattern:/^\/p\/([a-z0-9][a-z0-9-]{0,100}\/[a-z0-9][a-z0-9-]{2,180})-\d{6,10}\/?$/i,opaqueColour:true},
  // Mango
  {hosts:["shop.mango.com"],pattern:/^\/[a-z]{2}\/[a-z]{2}\/p\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,5}([a-z0-9][a-z0-9-]{2,180})\/\d{8}\/\d{2}\/\d{2}\/?$/i,brand:"Mango",opaqueColour:true},
  // adidas
  {hosts:["adidas.be","adidas.nl","adidas.com"],pattern:/^\/[a-z]{2}\/([a-z0-9][a-z0-9-]{2,180})\/[a-z]{1,2}\d{4,5}\.html$/i,brand:"adidas",opaqueColour:true},
  // COS
  {hosts:["cos.com"],pattern:/^\/[a-z]{2}-[a-z]{2}(?:-[a-z])?\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}product\/([a-z0-9][a-z0-9-]{2,180})-\d{10}\/?$/i,brand:"COS",opaqueColour:true},
  // ARKET
  {hosts:["arket.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/product\/([a-z0-9][a-z0-9-]{2,180})-\d{10}\/?$/i,brand:"ARKET",opaqueColour:true},
  // Dickies
  {hosts:["dickies.eu"],pattern:/^\/[a-z]{2}-[a-z]{2}\/products\/([a-z0-9][a-z0-9-]{2,180})-dk[a-z0-9]{10,14}-[a-z0-9-]{2,40}\/?$/i,brand:"Dickies",opaqueColour:true},
  // Carhartt
  {hosts:["carhartt.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/p\/([a-z0-9][a-z0-9-]{2,180})\/\d{6}-[a-z0-9]{6,12}\/?$/i,brand:"Carhartt",opaqueColour:true},
  // WE Fashion
  {hosts:["wefashion.com"],pattern:/^\/[a-z]{2}_[a-z]{2}\/([a-z0-9][a-z0-9-]{2,180})-\d{8}_\d{4}\.html$/i,opaqueColour:true},
  // INNO
  {hosts:["inno.be"],pattern:/^\/(?:nl|fr)\/([a-z0-9][a-z0-9-]{2,180})\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.html$/i,opaqueColour:true},
  // Torfs
  {hosts:["torfs.be"],pattern:/^\/(?:nl|fr)\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,5}([a-z0-9][a-z0-9-]{2,180})\/\d{8}\.html$/i,opaqueColour:true},
  // Essentiel Antwerp
  {hosts:["essentiel-antwerp.com"],pattern:/^\/[a-z]{2}_[a-z]{2}\/p\/([a-z0-9][a-z0-9-]{2,180})\/?$/i,brand:"Essentiel Antwerp",opaqueColour:true},
  // LolaLiza
  {hosts:["lolaliza.com"],pattern:/^\/be-nl\/([a-z0-9][a-z0-9_-]{2,180})-\d{7,8}(?:_\d{4})?\.html$/i,brand:"LolaLiza",opaqueColour:true},
  // Xandres
  {hosts:["xandres.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/products\/([a-z0-9][a-z0-9-]{2,180})-\d{5}-\d{2}-\d{4}\/?$/i,brand:"Xandres",opaqueColour:true},
  // Mayerline
  {hosts:["mayerline.be"],pattern:/^\/[a-z]{2}-[a-z]{2}\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}([a-z0-9][a-z0-9-]{2,180})\/\d{6}[a-z]{3}\.html$/i,opaqueColour:true},
  // Paprika
  {hosts:["paprika-shopping.be"],pattern:/^\/(?:nl|fr)\/products\/([a-z0-9][a-z0-9-]{2,180})-[a-z]\d{2}[a-z]\d{6}\/?$/i,brand:"Paprika",opaqueColour:true},
  // ONLY
  {hosts:["only.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/product\/\d{8}_\d{1,5}(?:_\d{6,8})?\/([a-z0-9][a-z0-9-]{2,180})\/?$/i,opaqueColour:true},
  // Vero Moda
  {hosts:["veromoda.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/product\/\d{8}_\d{1,5}_\d{6,8}\/([a-z0-9][a-z0-9-]{2,180})\/?$/i,brand:"Vero Moda",opaqueColour:true},
  // NAME IT
  {hosts:["nameit.com"],pattern:/^\/nl-be\/(?:[a-z0-9][a-z0-9-]{0,100}\/){0,4}([a-z0-9][a-z0-9-]{2,180})-\d{8}_[a-z0-9]{1,60}(?:_\d{6,8})?\.html$/i,brand:"NAME IT",opaqueColour:true},
  // Bershka
  {hosts:["bershka.com"],pattern:/^\/be\/nl\/([a-z0-9][a-z0-9-]{2,180})-c0p\d{8,12}\.html$/i,brand:"Bershka",opaqueColour:true},
  // Stradivarius
  {hosts:["stradivarius.com"],pattern:/^\/be\/([a-z0-9][a-z0-9-]{2,180})-l\d{8}\/?$/i,brand:"Stradivarius",opaqueColour:true},
  // Reserved
  {hosts:["reserved.com"],pattern:/^\/be\/(?:nl|fr)\/([a-z0-9][a-z0-9-]{2,180})-\d{3}[a-z0-9]{2}-[a-z0-9]{3}\/?$/i,brand:"Reserved",opaqueColour:true},
  // Sinsay
  {hosts:["sinsay.com"],pattern:/^\/de\/de\/([a-z0-9][a-z0-9-]{2,180})-[a-z0-9]{5}-[a-z0-9]{3}\/?$/i,brand:"Sinsay",opaqueColour:true},
  // Primark
  {hosts:["primark.com"],pattern:/^\/(?:nl|fr)-be\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{12}\/?$/i},
  // Kiabi
  {hosts:["kiabi.be"],pattern:/^\/nl\/([a-z0-9][a-z0-9-]{2,180})_P\d{6,9}C\d{6,9}$/},
  // HEMA
  {hosts:["hema.com","hema.be","hema.nl"],pattern:/^\/nl-be\/(?:[a-z0-9][a-z0-9-]{0,80}\/){1,6}([a-z0-9][a-z0-9-]{2,180})-\d{8}\.html$/i,brand:"HEMA",opaqueColour:true},
  // Peek & Cloppenburg
  {hosts:["peek-cloppenburg.de"],pattern:/^\/de\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{7}\/?$/i,opaqueColour:true},
  // Tommy Hilfiger
  {hosts:["be.tommy.com"],pattern:/^\/([a-z0-9][a-z0-9-]{2,180})-mw0mw\d{5}[a-z0-9]{3}\/?$/i,brand:"Tommy Hilfiger",opaqueColour:true},
  // Calvin Klein
  {hosts:["calvinklein.be"],pattern:/^\/([a-z0-9][a-z0-9-]{2,180})-lv\d{3}[a-z]{2}\d{3}[a-z0-9]{3}\/?$/i,opaqueColour:true},
  // Marc O'Polo
  {hosts:["marc-o-polo.com"],pattern:/^\/nl-be\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{10}_\d{4}\/?$/i,brand:"Marc O'Polo",opaqueColour:true},
  // Cast Iron
  {hosts:["castiron.pme-legend.com"],pattern:/^\/(?:nl|be)\/nl\/([a-z0-9][a-z0-9-]{2,180})-csis?(?:\d{5}|\d{7})-\d{3,4}\/?$/i,brand:"Cast Iron"},
  // Vanguard
  {hosts:["vanguard.pme-legend.com"],pattern:/^\/(?:nl|be)\/nl\/([a-z0-9][a-z0-9-]{2,180})-vsis?(?:\d{5}|\d{7})-\d{3,4}\/?$/i,brand:"Vanguard"},
  // Hackett London
  {hosts:["hackett.com"],pattern:/^\/eu\/en_(?:be|lu|ie|at)\/pd\/([a-z0-9][a-z0-9-]{2,180})-HM\d{6,7}(?:\d{3})?\.html$/,brand:"Hackett London",opaqueColour:true},
  // Brooks Brothers
  {hosts:["brooksbrothers.eu"],pattern:/^\/en-(?:be|nl|ie|gr|hr|ro|gb)\/men\/clothing\/casual-shirts\/([a-z0-9][a-z0-9-]{2,180})-\d{10}US\d{9}\.html$/,brand:"Brooks Brothers"},
  // Levi's
  {hosts:["levi.com"],pattern:/^\/[a-z]{2}\/[a-z]{2}_[a-z]{2}\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}([a-z0-9][a-z0-9-]{2,180})\/p\/[a-z0-9]{9,12}\/?$/i,brand:"Levi's",opaqueColour:true},
  // Diesel
  {hosts:["be.diesel.com"],pattern:/^\/[a-z]{2}\/[a-z0-9-]{1,60}\/([a-z0-9][a-z0-9-]{2,180})\/[a-z0-9]{10,20}\.html$/i,brand:"Diesel",opaqueColour:true},
  // Replay
  {hosts:["replayjeans.com"],pattern:/^\/[a-z]{2}\/[a-z]{2}\/([a-z0-9][a-z0-9-]{2,180})-[a-z]\d{3}-\d{3}-\d{3}-[a-z]\d{2}-\d{3}\/?$/i,brand:"Replay",opaqueColour:true},
  // Lee
  {hosts:["eu.lee.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/shop\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}([a-z0-9][a-z0-9-]{2,180})-\d{9}\.html$/i,brand:"Lee",opaqueColour:true},
  // Wrangler
  {hosts:["eu.wrangler.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/shop\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}([a-z0-9][a-z0-9-]{2,180})-\d{9}\.html$/i,brand:"Wrangler",opaqueColour:true},
  // PUMA
  {hosts:["eu.puma.com"],pattern:/^\/[a-z]{2}\/[a-z]{2}\/pd\/([a-z0-9][a-z0-9-]{2,180})\/\d{6}\/?$/i,brand:"PUMA",opaqueColour:true},
  // Notre
  {hosts:["notre-shop.com"],pattern:/^\/(?:collections\/[a-z0-9-]{1,100}\/)?products\/([a-z0-9][a-z0-9-]{2,180})\/?$/i,opaqueColour:true},
  // Converse
  {hosts:["converse.com"],pattern:/^\/(?:fr\/|be\/(?:nl\/|fr\/)?|)shop\/p\/([a-z0-9][a-z0-9-]{2,180})\/[a-z0-9]{5,12}(?:_\d{3})?\.html$/i,brand:"Converse",opaqueColour:true},
  // Vans
  {hosts:["vans.com"],pattern:/^\/(?:nl|fr)-be\/p\/([a-z0-9][a-z0-9-]{2,180})-VN[A-Z0-9]{9}\/?$/i,brand:"Vans",opaqueColour:true},
  // Decathlon
  {hosts:["decathlon.be"],pattern:/^\/(?:nl|fr)\/p\/([a-z0-9][a-z0-9-]{2,180})\/\d{5,8}\/c\d{1,5}m\d{7,9}\/?$/i,opaqueColour:true},
  // Foot Locker
  {hosts:["footlocker.be","footlocker.nl","footlocker.eu"],pattern:/^\/[a-z]{2}\/product\/([a-z0-9][a-z0-9-]{2,180})\/\d{12}\.html$/i,opaqueColour:true},
  // Sarenza
  {hosts:["sarenza.com"],pattern:/^\/be\/nl\/([a-z0-9][a-z0-9-]{2,180})\/PCID_\d{6,9}\.html$/i,opaqueColour:true},
  // Clarks
  {hosts:["clarks.com"],pattern:/^\/en-(?:be|nl|de|fr|ie)\/([a-z0-9][a-z0-9-]{2,180})\/\d{8}-p\/?$/i,brand:"Clarks",opaqueColour:true},
  // Timberland
  {hosts:["timberland.com"],pattern:/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{1,80}-\d{5,6}\/([a-z0-9][a-z0-9-]{2,180})-TB[A-Z0-9]{9}\/?$/i,brand:"Timberland",opaqueColour:true},
  // The North Face
  {hosts:["thenorthface.com"],pattern:/^\/(?:nl|fr)-be\/p\/[a-z0-9-]{1,80}-\d{6}\/([a-z0-9][a-z0-9-]{2,180})-NF0A[A-Z0-9]{4}\/?$/i,brand:"The North Face",opaqueColour:true},
  // Patagonia
  {hosts:["eu.patagonia.com"],pattern:/^\/[a-z]{2}\/[a-z]{2}\/product\/([a-z0-9][a-z0-9-]{2,180})\/\d{5}\.html$/i,brand:"Patagonia",opaqueColour:true},
  // Columbia
  {hosts:["columbiasportswear.be"],pattern:/^\/NLBE\/p\/([a-z0-9][a-z0-9-]{2,180})-\d{7}\.html$/i,brand:"Columbia",opaqueColour:true},
  // Nike: published product links use a route token and exact article/colour ID.
  {hosts:["nike.com"],pattern:/^\/[a-z]{2}(?:-[a-z]{2})?\/t\/([a-z0-9-]{3,180})-[a-z0-9]{6,12}\/[a-z]{2}\d{4}-\d{3}\/?$/i,opaqueColour:true},
  // Ralph Lauren
  {hosts:["ralphlauren.be","ralphlauren.nl","ralphlauren.eu","ralphlauren.com"],pattern:/^\/[a-z]{2}(?:-[a-z]{2})?\/([a-z0-9-]{3,180})-\d{6,10}\.html$/i,brand:"Ralph Lauren"},
  // Jack & Jones
  {hosts:["jackjones.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/product\/\d{8}_\d{1,8}(?:_\d{5,10})?\/([a-z0-9-]{3,180})\/?$/i,brand:"Jack & Jones",opaqueColour:true},
  // Selected
  {hosts:["selected.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/p\/([a-z0-9-]{3,180})\/\d{8}_[a-z0-9]{2,40}(?:_\d{5,10})?\/?$/i,brand:"Selected",opaqueColour:true},
  // VILA
  {hosts:["vila.com"],pattern:/^\/[a-z]{2}-[a-z]{2}\/([a-z0-9-]{3,180})-(?:\d{8}_[a-z0-9]{2,40}(?:_\d{5,10})?|\d{13})\.html$/i,brand:"VILA",opaqueColour:true,articleEvidence:true},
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

export function observedProductPathHint(hostname:string,path:string):PathHint|null{
  const host=hostname.replace(/^www\./,"");
  // Reject account/navigation segments even when the tail resembles an article.
  if(path.length>500||/%(?:2f|5c|00|2e)/i.test(path)||
     path.split("/").some(part=>/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?)$/i.test(part)))return null;
  const storefront=storefrontPathHint(hostname,path);
  if(storefront)return storefront;
  const reviewed=reviewedRetailerPathHint(hostname,path);
  if(reviewed)return reviewed;
  const local=localShopPathHint(hostname,path);
  if(local)return local;
  for(const route of routes){
    // Regional storefront subdomains must match exactly; never invent www aliases.
    if(!route.hosts.includes(host)||(host.split(".").length>2&&hostname!==host))continue;
    const slug=path.match(route.pattern)?.[1];
    if(slug)return {slug,brand:route.brand,opaqueColour:route.opaqueColour,articleEvidence:route.articleEvidence};
  }
  return null;
}
