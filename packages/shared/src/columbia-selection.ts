// Observed Belgian Columbia product route. A colour or size selector must
// belong to the exact style in the path, not another product on the page.
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
export function columbiaStyle(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||!["columbiasportswear.be","www.columbiasportswear.be"].includes(page.hostname))return null;
  return page.pathname.match(/^\/NLBE\/p\/[a-z0-9][a-z0-9-]{2,180}-(\d{7})\.html$/i)?.[1]??null;
}
export function columbiaSelection(page:URL):{style:string;colour:string|null}|null{
  const style=columbiaStyle(page);
  if(!style)return null;
  const colourKey="dwvar_"+style+"_color",sizeKey="dwvar_"+style+"_size";
  const keys=[...page.searchParams.keys()].filter(k=>!tracking.test(k));
  if(keys.some(k=>![colourKey,sizeKey].includes(k)||page.searchParams.getAll(k).length!==1))return null;
  const colour=page.searchParams.get(colourKey),size=page.searchParams.get(sizeKey);
  if(colour!==null&&!/^\d{3}$/.test(colour))return null;
  if(size!==null&&(!colour||!/^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|[1-9]\d{0,2}(?:\.5)?)$/.test(size)))return null;
  return {style,colour};
}
export function columbiaSizeNavigation(page:URL,key:string):boolean{
  const selection=columbiaSelection(page);
  return !!selection?.colour&&key==="dwvar_"+selection.style+"_size"&&page.searchParams.has(key);
}
