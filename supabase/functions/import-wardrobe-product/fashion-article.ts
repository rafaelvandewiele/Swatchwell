// Observed colour-specific COS and Levi's PDP identifiers. Preserve storefront
// and all variant query parameters; a different colour/article is not an alias.
function safeProductHost(page:URL,hosts:readonly string[]):boolean{
  return page.protocol==="https:"&&!page.username&&!page.password&&!page.port&&hosts.includes(page.hostname)&&!/%(?:2f|5c|00|2e)/i.test(page.pathname)&&!page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search|blog)$/i.test(part));
}
export function cosArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["cos.com","www.cos.com"]))return null;
  const match=page.pathname.match(/^\/(en-(?:eu(?:-e)?|nl))(?:\/[a-z0-9][a-z0-9-]{0,80}){2,7}\/product\/[a-z0-9][a-z0-9-]{2,180}-(\d{10})\/?$/i);
  return match?"/"+match[1].toLowerCase()+"/product/"+match[2]:null;
}
export function levisArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["levi.com","www.levi.com"]))return null;
  const match=page.pathname.match(/^\/(BE\/(?:nl_BE|fr_BE|en))(?:\/[a-z0-9][a-z0-9-]{0,150}){0,8}\/p\/([a-z0-9]{9})\/?$/i);
  if(!match||!/[0-9]/.test(match[2])||page.pathname.split("/").some(part=>part.toLowerCase()==="c"))return null;
  return "/"+match[1].toLowerCase()+"/p/"+match[2].toUpperCase();
}
// Diesel embeds style, wash and colour in the full Belgian article ID.
export function dieselArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["be.diesel.com"]))return null;
  const match=page.pathname.match(/^\/(en|fr)\/[a-z0-9][a-z0-9-]{0,80}\/[a-z0-9][a-z0-9-]{2,180}\/([A-Z]\d{5}[A-Z0-9]{5}[A-Z0-9]{2,3})\.html$/);
  return match?"/"+match[1]+"/article/"+match[2]:null;
}
// Only the observed Belgian 574 family. The parent style selector must be
// tied to the exact parent ID; width/size-specific article paths stay distinct.
export function newBalanceProductRoute(page:URL):{parent:string|null;style:string|null;prefix:string}|null{
  if(!safeProductHost(page,["newbalance.be","www.newbalance.be"]))return null;
  const match=page.pathname.match(/^\/(?:fr|nl|en)\/pd\/574\/((?:U|ML|WL)574)(?:V2-(\d{5})|([A-Z0-9]{2,5})-[A-Z]{1,2}-\d{2,3})\.html$/);
  if(!match)return null;
  return {parent:match[2]?match[1]+"V2-"+match[2]:null,style:match[3]?match[1]+match[3]:null,prefix:match[1]};
}
export function newBalanceStyleParameter(page:URL,key:string):boolean{
  const route=newBalanceProductRoute(page);
  return !!route?.parent&&key==="dwvar_"+route.parent+"_style"&&page.searchParams.getAll(key).length===1&&new RegExp("^"+route.prefix+"[A-Z0-9]{2,5}$").test(page.searchParams.get(key)??"");
}
export function newBalanceSelection(page:URL):{style:string|null}|null{
  const route=newBalanceProductRoute(page);
  if(!route)return null;
  const keys=[...page.searchParams.keys()].filter(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key));
  if(keys.length===0)return {style:route.style};
  return keys.length===1&&newBalanceStyleParameter(page,keys[0])?{style:page.searchParams.get(keys[0])}:null;
}
// Torfs publishes a six-digit colour article and two extra size digits.
// Keep the full source URL, but compare the wardrobe's colour article.
export function torfsArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["torfs.be","www.torfs.be"]))return null;
  const match=page.pathname.match(/^\/(nl)(?:\/[a-z0-9][a-z0-9-]{0,100}){1,8}\/(\d{6})(?:\d{2})?\.html$/i);
  return match?"/"+match[1].toLowerCase()+"/article/"+match[2]:null;
}
// Carhartt's observed EU SKU includes style, colour, size and fit. Retain
// the complete SKU; a different size/colour is not an implicit alias.
export function carharttArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["carhartt.com","www.carhartt.com"]))return null;
  const match=page.pathname.match(/^\/en-eu\/p\/(?:[a-z0-9][a-z0-9-]{2,180}\/)?(\d{6}-[A-Z0-9]{3}(?:XS|S|M|L|XL|2XL)REG)\/?$/);
  return match?"/en-eu/p/"+match[1]:null;
}
// Preserve the full opaque Birkenstock article slug and storefront; its
// colour suffix alone is not unique across different materials/models.
export function birkenstockProductPath(page:URL):boolean{
  return safeProductHost(page,["birkenstock.com","www.birkenstock.com"])&&/^\/be-nl\/[a-z0-9][a-z0-9-]{2,100}\/[a-z0-9][a-z0-9-]{2,180}-0-[a-z0-9-]{1,60}-[uw]_\d{1,6}\.html$/i.test(page.pathname);
}
export function birkenstockArizonaPath(page:URL):boolean{
  return birkenstockProductPath(page)&&/^\/be-nl\/arizona-[a-z0-9-]+\/arizona-/i.test(page.pathname);
}
// The public Fred Perry EU and UK URLs repeat the full style before the
// colour code. Never compare across storefronts or truncate that colour.
export function fredPerryArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["fredperry.com","www.fredperry.com"]))return null;
  const match=page.pathname.match(/^\/(eu\/)?(?:[a-z0-9][a-z0-9-]{0,100}\/){0,5}([a-z]\d{2,5})-\2-([a-z0-9]{3})\.html$/i);
  if(!match||/^\/[a-z]{2}(?:-[a-z]{2})?\//i.test(page.pathname)&&!match[1])return null;
  return "/"+(match[1]?"eu/":"")+"article/"+match[2].toUpperCase()+"-"+match[3].toUpperCase();
}
