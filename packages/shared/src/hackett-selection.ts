// Observed Hackett EU routes: compare selected style, colour and locale.
// This comparison key is not a request URL; retain the pasted source link.
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
export function hackettStyle(page:URL):{style:string;embedded:string|null}|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||page.hostname.replace(/^www\./,"")!=="hackett.com")return null;
  const m=page.pathname.match(/^\/eu\/en_(?:be|lu|ie|at)\/pd\/[a-z0-9][a-z0-9-]{2,180}-(HM\d{6,7})(\d{3})?\.html$/);
  return m?{style:m[1],embedded:m[2]??null}:null;
}
export function hackettSelection(page:URL):{style:string;colour:string|null}|null{
  const route=hackettStyle(page);
  if(!route||page.hash)return null;
  const keys=[...page.searchParams.keys()].filter(k=>!tracking.test(k));
  if(keys.some(k=>k!=="color"||page.searchParams.getAll(k).length!==1))return null;
  const colour=page.searchParams.get("color");
  if(colour!==null&&(!/^\d{3}$/.test(colour)||route.embedded!==null&&route.embedded!==colour))return null;
  return {style:route.style,colour:route.embedded??colour};
}
export function hackettArticlePath(page:URL):string|null{
  const selection=hackettSelection(page);
  return selection?.colour?"/"+page.pathname.split("/").slice(1,3).join("/")+"/article/"+selection.style+"-"+selection.colour:null;
}
// The comparison key already includes the validated colour. Do not strip
// this selector from the actual source URL or request.
export function hackettComparisonColour(page:URL,key:string):boolean{
  return key==="color"&&!!hackettArticlePath(page)&&page.searchParams.has(key);
}
