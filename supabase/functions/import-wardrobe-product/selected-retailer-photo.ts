import {type SelectedRetailer} from "./selected-retailer-article.ts";
// Exact historical published photo routes; use only metadata-anchored URLs.
// The URL shape is not proof of permission, live availability or image bytes.
export type SelectedAsset={retailer:SelectedRetailer;article:string;key:string;width:number|null;height:number|null;packshot:boolean;view:string;market?:string;version?:string};
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
const dim=(s:string|null):number|null=>s!==null&&/^[1-9]\d{0,3}$/.test(s)&&Number(s)<=5760?Number(s):null;
const keysAre=(u:URL,keys:readonly string[])=>{const actual:string[]=[];u.searchParams.forEach((_value,key)=>actual.push(key));return actual.length===keys.length&&keys.every(k=>u.searchParams.getAll(k).length===1);};
export function selectedRetailerMediaHost(u:URL):SelectedRetailer|null{
  if(u.hostname==="image1.lacoste.com")return "lacoste";
  if(u.hostname==="assets.thenorthface.eu")return "thenorthface";
  if(u.hostname==="media.columbia.com")return "columbia";
  return null;
}
export function selectedRetailerPhoto(u:URL):SelectedAsset|null{
  const retailer=selectedRetailerMediaHost(u);
  if(!retailer||!safe(u))return null;
  const key=u.origin+u.pathname;
  if(retailer==="lacoste"){
    const m=u.pathname.match(/^\/dw\/image\/v2\/AAQM_PRD\/on\/demandware\.static\/Sites-BE-Site\/Sites-master\/(nl_BE|fr_BE)\/dw[a-f0-9]{8}\/([a-z]{1,2}\d{4})_([a-z0-9]{3,4})_(\d{2,3})\.jpg$/i);
    const width=dim(u.searchParams.get("imwidth"));
    if(!m||width===null||!keysAre(u,["impolicy","imwidth"])||u.searchParams.get("impolicy")!=="pctp")return null;
    return {retailer,article:m[2].toUpperCase()+"_"+m[3].toUpperCase(),market:m[1],view:m[4],key:key+"?impolicy=pctp",width,height:null,packshot:false};
  }
  if(retailer==="columbia"){
    const m=u.pathname.match(/^\/i\/columbia\/(\d{7})_(\d{3})_([a-z][a-z0-9]{0,5})_om$/);
    const width=dim(u.searchParams.get("w")),height=dim(u.searchParams.get("h"));
    if(!m||width===null||height===null||!keysAre(u,["fmt","h","w"])||u.searchParams.get("fmt")!=="auto")return null;
    const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a,d=gcd(width,height);
    return {retailer,article:m[1]+"_"+m[2],view:m[3],key:key+"#"+width/d+":"+height/d,width,height,packshot:false};
  }
  if(u.search)return null;
  const m=u.pathname.match(/^\/images\/t_img\/([^/]+)\/(dpr_2\.0\/)?(v\d{10})\/(NF0A[A-Z0-9]{7})-(HERO|ALT\d{1,2})\/([A-Za-z0-9-]{3,220})\.jpg$/);
  if(!m||!m[6].endsWith("-"+m[5]))return null;
  let transform:string;try{transform=decodeURIComponent(m[1]);}catch{return null;}
  const large=transform==="c_fill,f_auto,h_2500,e_sharpen:60,w_2000"&&!m[2];
  const small=transform==="c_fill,f_auto,h_625,e_sharpen:60,w_500"&&!!m[2];
  if(!large&&!small)return null;
  // Treat the observed small preset conservatively as below the import gate.
  return {retailer,article:m[4],version:m[3],view:m[5],key:u.origin+"/"+m[3]+"/"+m[4]+"-"+m[5]+"/"+m[6]+".jpg",width:large?2000:500,height:large?2500:625,packshot:false};
}
