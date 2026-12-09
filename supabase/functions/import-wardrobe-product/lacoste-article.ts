// Observed colour-specific Lacoste article links. Size is navigation only
// after the colour has been established from a valid URL.
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
export type LacosteRoute={model:string;colour:string|null;prefix:string};
export function lacosteProductRoute(page:URL):LacosteRoute|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||!["lacoste.com","www.lacoste.com"].includes(page.hostname))return null;
  const match=page.pathname.match(/^(\/(?:be\/(?:nl|fr)|nl)\/lacoste\/(?:[a-z0-9][a-z0-9-]{0,80}\/){1,8})([a-z]{1,2}\d{4})-00(?:-([a-z0-9]{3,4}))?\.html$/i);
  if(!match||page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search)$/i.test(part)))return null;
  return {prefix:match[1],model:match[2].toUpperCase(),colour:match[3]?.toUpperCase()??null};
}
export function lacosteSelection(page:URL):LacosteRoute|null{
  const route=lacosteProductRoute(page);
  if(!route)return null;
  const keys:string[]=[];
  page.searchParams.forEach((_value,key)=>{if(!tracking.test(key))keys.push(key);});
  if(keys.some(key=>!["color","size"].includes(key)||page.searchParams.getAll(key).length!==1))return null;
  const query=page.searchParams.get("color");
  if(query!==null&&(!/^[a-z0-9]{3,4}$/i.test(query)||route.colour&&route.colour!==query.toUpperCase()))return null;
  const colour=route.colour??query?.toUpperCase()??null;
  const size=page.searchParams.get("size");
  if(size!==null&&(!colour||!(/^[1-9]\d{0,2}$/.test(size))))return null;
  return {...route,colour};
}
export function lacosteArticlePath(page:URL):string|null{
  const route=lacosteSelection(page);
  return route?.colour?route.prefix+route.model+"-00-"+route.colour+".html":null;
}
export function lacosteSizeNavigation(page:URL,key:string):boolean{
  return key==="size"&&!!lacosteSelection(page)?.colour&&page.searchParams.has(key);
}
export function lacosteColourParameter(page:URL,key:string):boolean{
  return key==="color"&&!!lacosteArticlePath(page)&&page.searchParams.has(key);
}
