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
