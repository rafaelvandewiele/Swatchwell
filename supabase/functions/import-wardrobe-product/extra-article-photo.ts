// Narrow historical PDP and media contracts, extracted from the individual
// #117 source records. No fetching, URL synthesis, or new release permission.
export type ExtraRetailer="next"|"levis"|"diesel"|"vans"|"timberland"|"clarks";
export type ExtraArticle={retailer:ExtraRetailer;article:string};
export type ExtraAsset={retailer:ExtraRetailer;article:string;key:string;width:number|null;height:number|null;packshot:boolean;view:string;version?:string};
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
const host=(u:URL)=>u.hostname.replace(/^www\./,"");
const dim=(s:string|null):number|null=>s!==null&&/^[1-9]\d{0,3}$/.test(s)&&Number(s)<=5760?Number(s):null;
export function extraArticle(page:URL):ExtraArticle|null{
  if(!safe(page)||page.pathname.length>500||page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search|blog|wishlist)$/i.test(part)))return null;
  let m:RegExpMatchArray|null;
  switch(host(page)){
    case "nextdirect.com":
      m=page.pathname.match(/^\/be\/(?:en|nl|fr)\/style\/(?:su|sv)\d{6}\/([a-z]\d{5}|[a-z]{2}\d{4}|\d{6})\/?$/i);
      return m?{retailer:"next",article:m[1].toUpperCase()}:null;
    case "levi.com":
      m=page.pathname.match(/^\/BE\/(?:nl_BE|fr_BE|en)(?:\/[a-z0-9][a-z0-9-]{0,150}){0,8}\/p\/([a-z0-9]{9})\/?$/i);
      return m&&/\d/.test(m[1])&&!page.pathname.split("/").some(p=>p.toLowerCase()==="c")?{retailer:"levis",article:m[1].toUpperCase()}:null;
    case "be.diesel.com":
      if(page.hostname!=="be.diesel.com")return null;
      m=page.pathname.match(/^\/(?:en|fr)\/[a-z0-9][a-z0-9-]{0,80}\/[a-z0-9][a-z0-9-]{2,180}\/([A-Z]\d{5}[A-Z0-9]{5}[A-Z0-9]{2,3})\.html$/);
      return m?{retailer:"diesel",article:m[1]}:null;
    case "vans.com":
      m=page.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{2,180}-(VN[A-Z0-9]{9})\/?$/i);
      return m?{retailer:"vans",article:m[1].toUpperCase()}:null;
    case "timberland.com":
      m=page.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{1,80}-\d{5,6}\/[a-z0-9][a-z0-9-]{2,180}-(TB[A-Z0-9]{9})\/?$/i);
      return m?{retailer:"timberland",article:m[1].toUpperCase()}:null;
    case "clarks.com":
      m=page.pathname.match(/^\/(?:en|nl|fr)-(?:be|nl)\/[a-z0-9][a-z0-9-]{2,180}\/(\d{8})-p\/?$/i);
      return m?{retailer:"clarks",article:m[1]}:null;
    default:return null;
  }
}
// Match only a complete familiar SKU format. An unrecognised merchant SKU
// is not evidence; explicit Product/Offer URLs must still agree. Next's
// parent style is part of the URL identity, so its SKU alone cannot suffice.
export function extraSku(retailer:ExtraRetailer,sku:unknown):string|null{
  if(typeof sku!=="string")return null;
  const raw=sku.trim().toUpperCase();
  switch(retailer){
    case "next": return /^(?:[A-Z]\d{2}-?\d{3}|[A-Z]{2}\d{4}|\d{6})$/.test(raw)?raw.replace("-",""):null;
    case "levis":return /^[A-Z0-9]{5}-?[A-Z0-9]{4}$/.test(raw)?raw.replace("-",""):null;
    case "diesel":return /^[A-Z]\d{5}(?:_?[A-Z0-9]{5})(?:_?[A-Z0-9]{2,3})$/.test(raw)?raw.replace(/_/g,""):null;
    case "vans":return /^VN[A-Z0-9]{9}$/.test(raw)?raw:null;
    case "timberland":return /^TB[A-Z0-9]{9}$/.test(raw)?raw:null;
    case "clarks":return /^\d{8}$/.test(raw)?raw:null;
  }
}
export function extraMediaRetailer(u:URL):ExtraRetailer|null{
  if(u.hostname==="xcdn.next.co.uk")return "next";
  if(u.hostname==="lscoglobal.scene7.com")return "levis";
  if(u.hostname==="be.diesel.com"&&u.pathname.includes("/on/demandware.static/-/Sites-diesel-master-catalog/"))return "diesel";
  if(u.hostname==="assets.vans.eu")return "vans";
  if(u.hostname==="assets.timberland.eu")return "timberland";
  return null;
}
export function extraPublishedAsset(u:URL):ExtraAsset|null{
  const retailer=extraMediaRetailer(u);
  if(!retailer||!safe(u)||[...u.searchParams.keys()].some(k=>u.searchParams.getAll(k).length!==1))return null;
  const key=u.origin+u.pathname;
  if(retailer==="next"){
    const m=u.pathname.match(/^\/common\/items\/default\/default\/itemimages\/3_4Ratio\/product\/lge\/([a-z]\d{5}|[a-z]{2}\d{4}|\d{6})s(\d{1,2})?\.jpg$/i);
    if(!m||[...u.searchParams.keys()].some(k=>k!=="im"))return null;
    const im=u.searchParams.get("im"),resize=im?.match(/^Resize,width=([1-9]\d{0,3})$/),width=resize?dim(resize[1]):null;
    if(im!==null&&width===null)return null;
    return {retailer,article:m[1].toUpperCase(),view:m[2]??"",key,width,height:width===null?null:Math.floor(width*4/3),packshot:false};
  }
  if(retailer==="levis"){
    const m=u.pathname.match(/^\/is\/image\/lscoglobal\/MB_([A-Z0-9]{5})-([A-Z0-9]{4})_LSE_CM_(DA|D1|BV|SV|FV)$/);
    if(!m)return null;
    const policy={fit:"crop,1",fmt:"jpeg",op_usm:"0.6,0.6,8",qlt:"70",resMode:"sharp2"};
    const keys=[...u.searchParams.keys()];
    if(keys.length!==7||keys.some(k=>!Object.prototype.hasOwnProperty.call(policy,k)&&k!=="wid"&&k!=="hei")||Object.entries(policy).some(([k,v])=>u.searchParams.get(k)!==v))return null;
    const width=dim(u.searchParams.get("wid")),height=dim(u.searchParams.get("hei"));
    if(width===null||height===null)return null;
    const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a,d=gcd(width,height);
    // Crop ratio changes the actual presentation. Do not equate it.
    const canonical=new URL(u.href);canonical.searchParams.delete("wid");canonical.searchParams.delete("hei");canonical.searchParams.sort();
    return {retailer,article:m[1]+m[2],view:m[3],key:canonical.href+"#"+width/d+":"+height/d,width,height,packshot:false};
  }
  if(retailer==="diesel"){
    if(u.search!=="?q=80")return null;
    const m=u.pathname.match(/^(?:\/dw\/image\/v2\/BBLG_PRD)?\/on\/demandware\.static\/-\/Sites-diesel-master-catalog\/default\/dw[a-f0-9]{8}\/images\/large\/([A-Z]\d{5})_([A-Z0-9]{5})_([A-Z0-9]{2,3})_([ACDEFIR])\.jpg$/);
    if(!m)return null;
    return {retailer,article:m[1]+m[2]+m[3],view:m[4],key:u.href,width:null,height:null,packshot:false};
  }
  if(u.search)return null;
  const m=u.pathname.match(/^\/images\/t_img\/([^/]+)\/(dpr_2\.0\/)?(v\d{10})\/((?:VN|TB)[A-Z0-9]{9})-(HERO|ALT\d{1,2})\/([A-Za-z0-9-]{3,220})\.(jpg|png)$/);
  if(!m||!m[6].endsWith("-"+m[5]))return null;
  let transform:string;try{transform=decodeURIComponent(m[1]);}catch{return null;}
  let width:number,height:number;
  if(retailer==="vans"){
    if(!m[4].startsWith("VN")||m[7]!=="jpg")return null;
    if(transform==="c_fill,g_center,f_auto,h_2500,w_2000"&&!m[2]){width=2000;height=2500;}
    else if(transform==="c_fill,g_center,f_auto,h_815,e_unsharp_mask:100,w_652"&&m[2]){width=1304;height=1630;}
    else if(transform==="c_fill,g_center,f_auto,h_70,e_unsharp_mask:100,w_56"&&m[2]){width=112;height=140;}
    else return null;
  }else{
    if(!m[4].startsWith("TB")||m[7]!=="png"||!m[2])return null;
    if(transform==="f_auto,h_1300,e_sharpen:60,w_1300"){width=2600;height=2600;}
    else if(transform==="f_auto,h_650,e_sharpen:60,w_650"){width=1300;height=1300;}
    else return null;
  }
  return {retailer,article:m[4],version:m[3],view:m[5],key:u.origin+"/"+m[3]+"/"+m[4]+"-"+m[5]+"/"+m[6]+"."+m[7],width,height,packshot:false};
}
// Only individually inspected historical views, not a general numerical
// convention. No model-free claim for Levi's or unknown Next products.
export function extraPublishedLabel(asset:ExtraAsset,page:URL):string{
  if(asset.retailer==="next"&&asset.article==="F30002"&&/^\/be\/(?:en|nl|fr)\/style\/su620384\/f30002\/?$/i.test(page.pathname))
    return asset.view==="7"?"product only front view":asset.view===""||asset.view==="2"?"on model":asset.view==="8"?"detail photo":"";
  if(asset.retailer==="levis"&&asset.article==="005010165")
    return asset.view==="D1"||asset.view==="FV"?"on model front view":asset.view==="BV"?"on model back view":asset.view==="SV"?"on model side view":"on model lifestyle";
  if(asset.retailer==="timberland"&&asset.article==="TB110061713"){
    if(asset.view==="ALT4"&&asset.version==="v1712583859")return "product only front view (angled)";
    if(asset.view==="ALT2"&&asset.version==="v1712583807")return "product only top view";
  }
  return "";
}
