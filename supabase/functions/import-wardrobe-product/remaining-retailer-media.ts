import {columbiaSelection} from "./columbia-selection.ts";
// Exact public product routes and published image shapes. The caller must
// still require matching structured/canonical evidence and inspect bytes.
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash;
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
const dimension=(s:string|null)=>s!==null&&/^[1-9]\d{0,3}$/.test(s)&&Number(s)<=5760;
const keysAre=(u:URL,keys:readonly string[])=>[...u.searchParams.keys()].length===keys.length&&keys.every(k=>u.searchParams.getAll(k).length===1);
export function kiabiProduct(page:URL):{article:string;slug:string}|null{
  if(!safe(page)||root(page)!=="kiabi.be")return null;
  const m=page.pathname.match(/^\/nl\/([a-z0-9][a-z0-9-]{2,180})_P(\d{6,9})C(\d{6,9})$/);
  return m?{article:"P"+m[2]+"C"+m[3],slug:m[1]}:null;
}
export function clarksArticle(page:URL):string|null{
  if(!safe(page)||root(page)!=="clarks.com")return null;
  return page.pathname.match(/^\/en-(?:be|nl|de|fr|ie)\/[a-z0-9][a-z0-9-]{2,180}\/(\d{8})-p\/?$/i)?.[1]??null;
}
export const remainingMediaPath=(u:URL)=>u.hostname==="media.columbia.com"||u.hostname==="static.kiabi.be"||u.hostname==="cdn.media.amplience.net"&&u.pathname.startsWith("/i/clarks/");
export function remainingMediaAsset(u:URL){
  if(!safe(u)||!remainingMediaPath(u))return null;
  const key=u.origin+u.pathname;
  if(u.hostname==="media.columbia.com"){
    const m=u.pathname.match(/^\/i\/columbia\/(\d{7})_(\d{3})_([a-z][a-z0-9]{0,5})_om$/);
    if(!m||!keysAre(u,["fmt","h","w"])||u.searchParams.get("fmt")!=="auto"||!dimension(u.searchParams.get("h"))||!dimension(u.searchParams.get("w")))return null;
    const width=Number(u.searchParams.get("w")),height=Number(u.searchParams.get("h"));
    // Reject a differently proportioned rendition as a distinct asset.
    const gcd=(a:number,b:number):number=>b===0?a:gcd(b,a%b),d=gcd(width,height);
    return {article:m[1]+"_"+m[2],key:key+"#"+width/d+":"+height/d,width,view:m[3],cropped:false,thumbnail:Math.min(width,height)<600||Math.max(width,height)<1000};
  }
  if(u.hostname==="static.kiabi.be"){
    const m=u.pathname.match(/^\/images\/([a-z0-9][a-z0-9-]{2,180})-([a-z]{2}\d{3})_(\d{1,2})_hd(\d{1,2})\.jpg$/i);
    if(!m||!keysAre(u,["width"])||!dimension(u.searchParams.get("width")))return null;
    const width=Number(u.searchParams.get("width"));
    return {article:m[2].toUpperCase(),slug:m[1].toLowerCase(),key,width,view:m[3]+"_hd"+m[4],cropped:false,thumbnail:width<600};
  }
  const m=u.pathname.match(/^\/i\/clarks\/(\d{8})_([A-Z]{2})_(\d{1,2})$/);
  if(!m||!keysAre(u,["fmt","img404","qlt","w"])||u.searchParams.get("fmt")!=="auto"||u.searchParams.get("img404")!=="imageNotFound"||u.searchParams.get("qlt")!=="75"||!dimension(u.searchParams.get("w")))return null;
  const width=Number(u.searchParams.get("w"));
  return {article:m[1],key,width,view:m[2]+"_"+m[3],cropped:false,thumbnail:width<1000};
}
export function remainingPageAsset(u:URL,page:URL){
  const asset=remainingMediaAsset(u);
  if(!asset)return null;
  if(u.hostname==="media.columbia.com"){
    const selection=columbiaSelection(page);
    return selection?.colour&&asset.article===selection.style+"_"+selection.colour?asset:null;
  }
  if(u.hostname==="static.kiabi.be"){
    // Kiabi image names don't contain the numeric P/C pair. Restrict
    // to the same slug AND an exact product metadata anchor in the caller.
    // Do not expand an unanchored gallery based only on title/reference.
    const item=kiabiProduct(page);
    return item&&"slug" in asset&&asset.slug===item.slug?asset:null;
  }
  return clarksArticle(page)===asset.article?asset:null;
}
export function remainingPhotoLabel(u:URL,page:URL):string{
  const a=remainingPageAsset(u,page);
  if(!a||u.hostname!=="cdn.media.amplience.net"||a.article!=="26188312")return "";
  return a.view==="GW_4"?"product only front view":a.view==="GW_1"||a.view==="GW_2"?"product only side view":a.view==="GW_3"?"sole detail photo":"";
}
