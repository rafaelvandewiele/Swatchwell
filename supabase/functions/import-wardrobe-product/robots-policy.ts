// Conservative robots.txt check for the factual-only pilot. No crawling,
// sitemap traversal, background requests, or access-control bypass.
export const IMPORT_AGENT="SwatchwellProductImport/1.0 (+https://swatchwell.app/)";
type Rule={allow:boolean;pattern:string};
type Group={agents:string[];rules:Rule[];unsupported:boolean};
function matches(pattern:string,path:string):boolean{
  const anchored=pattern.endsWith("$");
  const parts=(anchored?pattern.slice(0,-1):pattern).split("*");
  if(!path.startsWith(parts[0]))return false;
  if(parts.length===1)return !anchored||path===parts[0];
  let offset=parts[0].length;
  for(let i=1;i<parts.length;i++){
    const part=parts[i];
    if(anchored&&i===parts.length-1)return path.endsWith(part)&&path.length-part.length>=offset;
    const index=path.indexOf(part,offset);
    if(index<0)return false;
    offset=index+part.length;
  }
  return true;
}
// RFC-style percent escapes: decode only unreserved ASCII; keep reserved
// and non-ASCII bytes encoded. Shopify publishes encoded collection rules
// that must not inadvertently disable unrelated product pages.
function normalizedRule(value:string):string|null{
  if(!value.startsWith("/")||value.length>500||/\s/.test(value)||value.slice(0,-1).includes("$")||/%(?![0-9a-f]{2})/i.test(value))return null;
  try{
    return [...value].map(c=>c.charCodeAt(0)>127?encodeURIComponent(c):c).join("").replace(/%([a-f0-9]{2})/gi,(_,hex:string)=>{
      const decoded=String.fromCharCode(parseInt(hex,16));
      return /^[A-Za-z0-9._~-]$/.test(decoded)?decoded:"%"+hex.toUpperCase();
    });
  }catch{return null;}
}
export function robotsAllows(source:string,path:string):boolean{
  if(!source||source.length>131072||!/^\/[A-Za-z0-9/_?=.-]+$/.test(path)||/[\u0000\uFFFD]/.test(source))return false;
  const groups:Group[]=[];let group:Group|undefined;let sawRule=false;
  for(const raw of source.split(/\r?\n/)){
    const line=raw.split("#",1)[0].trim();
    if(!line)continue;
    const colon=line.indexOf(":");
    if(colon<1)return false;
    const key=line.slice(0,colon).trim().toLowerCase(),value=line.slice(colon+1).trim();
    if(key==="user-agent"){
      if(!group||sawRule){group={agents:[],rules:[],unsupported:false};groups.push(group);sawRule=false;}
      if(!/^(?:\*|[A-Za-z0-9_-]+)$/.test(value))return false;
      group.agents.push(value.toLowerCase());continue;
    }
    if(!group)continue;
    if(key==="allow"||key==="disallow"){
      sawRule=true;
      if(!value)continue;
      const pattern=normalizedRule(value);
      if(pattern===null)group.unsupported=true;
      else group.rules.push({allow:key==="allow",pattern});
    }else if(key==="crawl-delay"||key==="request-rate"||key==="visit-time"){
      sawRule=true;if(value)group.unsupported=true;
    }
  }
  const exact=groups.filter(g=>g.agents.includes("swatchwellproductimport"));
  const relevant=exact.length?exact:groups.filter(g=>g.agents.includes("*"));
  if(!relevant.length||relevant.some(g=>g.unsupported))return false;
  let length=-1,allowed=true;
  for(const rule of relevant.flatMap(g=>g.rules)){
    if(!matches(rule.pattern,path))continue;
    const size=rule.pattern.replace(/[*$]/g,"").length;
    if(size>length){length=size;allowed=rule.allow;}
    else if(size===length&&!rule.allow)allowed=false; // conservative tie
  }
  return allowed;
}
