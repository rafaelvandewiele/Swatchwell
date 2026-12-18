// Narrow historical PDP and media contracts, extracted from the individual
// #117 source records. No fetching, URL synthesis, or new release permission.
import {denimPrimarkArticle,denimPrimarkMediaRetailer,denimPrimarkPublishedAsset,denimPrimarkPhotoLabel,type DenimPrimarkRetailer} from "./denim-primark-photo.ts";
import {selectedRetailerSku,type SelectedRetailer} from "./selected-retailer-article.ts";
import {selectedRetailerMediaHost,selectedRetailerPhoto} from "./selected-retailer-photo.ts";
import {catalogueArticle,catalogueSku,catalogueMediaRetailer,cataloguePhoto,cataloguePhotoLabel,type CatalogueRetailer} from "./catalogue-photo.ts";
export type ExtraRetailer=CatalogueRetailer|SelectedRetailer|DenimPrimarkRetailer|"next"|"levis"|"diesel"|"vans"|"timberland"|"clarks"|"footlocker"|"converse"|"only";
export type ExtraArticle={retailer:ExtraRetailer;article:string};
export type ExtraAsset={retailer:ExtraRetailer;article:string;key:string;width:number|null;height:number|null;packshot:boolean;view:string;version?:string;family?:string;market?:string};
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
const host=(u:URL)=>u.hostname.replace(/^www\./,"");
const dim=(s:string|null):number|null=>s!==null&&/^[1-9]\d{0,3}$/.test(s)&&Number(s)<=5760?Number(s):null;
export function extraArticle(page:URL):ExtraArticle|null{
  if(!safe(page)||page.pathname.length>500||page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search|blog|wishlist)$/i.test(part)))return null;
  const catalogue=catalogueArticle(page);
  if(catalogue)return catalogue;
  const denimPrimark=denimPrimarkArticle(page);
  if(denimPrimark)return denimPrimark;
  let m:RegExpMatchArray|null;
  switch(host(page)){
    case "footlocker.be":
    case "footlocker.nl":
    case "footlocker.eu":
      m=page.pathname.match(/^\/[a-z]{2}\/product\/(?:[a-z0-9][a-z0-9-]{2,180}|~)\/(\d{12})\.html$/i);
      return m?{retailer:"footlocker",article:m[1]}:null;
    case "only.com":
      m=page.pathname.match(/^\/[a-z]{2}-[a-z]{2}\/product\/(\d{8}_\d{1,5}(?:_\d{6,8})?)\/[a-z0-9][a-z0-9-]{2,180}\/?$/i);
      return m?{retailer:"only",article:m[1]}:null;
    case "converse.com":
      // This adapter knows the documented white M7652C article, including
      // its selected suffix. Other routes need their own gallery evidence.
      m=page.pathname.match(/^\/fr\/shop\/p\/[a-z0-9][a-z0-9-]{2,180}\/(M7652C_120)\.html$/i);
      return m?{retailer:"converse",article:m[1].toUpperCase()}:null;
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
    case "dickies":case "sarenza":case "brooksbrothers":case "clarks":return catalogueSku(retailer,sku);
    case "lacoste":case "thenorthface":case "columbia":return selectedRetailerSku(retailer,sku);
    case "lee":case "wrangler":return /^\d{9}$/.test(raw)?raw:null;
    case "primark":return /^\d{12}$/.test(raw)?raw:null;
    case "footlocker":return /^\d{12}$/.test(raw)?raw:null;
    case "only":return /^\d{8}(?:_\d{1,5}(?:_\d{6,8})?)?$/.test(raw)?raw:null;
    case "converse":return /^[A-Z0-9]{5,12}(?:_\d{3})?$/.test(raw)?raw:null;
    case "next": return /^(?:[A-Z]\d{2}-?\d{3}|[A-Z]{2}\d{4}|\d{6})$/.test(raw)?raw.replace("-",""):null;
    case "levis":return /^[A-Z0-9]{5}-?[A-Z0-9]{4}$/.test(raw)?raw.replace("-",""):null;
    case "diesel":return /^[A-Z]\d{5}(?:_?[A-Z0-9]{5})(?:_?[A-Z0-9]{2,3})$/.test(raw)?raw.replace(/_/g,""):null;
    case "vans":return /^VN[A-Z0-9]{9}$/.test(raw)?raw:null;
    case "timberland":return /^TB[A-Z0-9]{9}$/.test(raw)?raw:null;
  }
}
export function extraMediaRetailer(u:URL):ExtraRetailer|null{
  const catalogue=catalogueMediaRetailer(u);
  if(catalogue)return catalogue;
  const selected=selectedRetailerMediaHost(u);
  if(selected)return selected;
  const denimPrimark=denimPrimarkMediaRetailer(u);
  if(denimPrimark)return denimPrimark;
  if(u.hostname==="assets.footlocker.com")return "footlocker";
  if(u.hostname==="images.only.com")return "only";
  if(host(u)==="converse.com"&&u.pathname.includes("/Sites-cnv-master-catalog-we/"))return "converse";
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
  if(retailer==="dickies"||retailer==="sarenza"||retailer==="brooksbrothers"||retailer==="clarks")return cataloguePhoto(u);
  if(retailer==="lacoste"||retailer==="thenorthface"||retailer==="columbia")return selectedRetailerPhoto(u);
  if(retailer==="lee"||retailer==="wrangler"||retailer==="primark")return denimPrimarkPublishedAsset(u);
  const key=u.origin+u.pathname;
  if(retailer==="footlocker"){
    const m=u.pathname.match(/^\/is\/image\/FLDM\/(\d{12})_(\d{2})$/);
    if(!m||u.searchParams.get("bfc")!=="on"||u.searchParams.get("fmt")!=="webp-alpha")return null;
    const keys=[...u.searchParams.keys()];
    if(keys.some(k=>!["bfc","fmt","wid","hei","scl"].includes(k)))return null;
    const scl=u.searchParams.get("scl"),w=u.searchParams.get("wid"),h=u.searchParams.get("hei");
    if(scl!==null&&(scl!=="1"||w!==null||h!==null))return null;
    const width=dim(w),height=dim(h);
    if(w!==null||h!==null){if(width===null||height===null||width!==height)return null;}
    return {retailer,article:m[1],view:m[2],key:key+"?bfc=on&fmt=webp-alpha",width,height,packshot:false};
  }
  if(retailer==="only"){
    const m=u.pathname.match(/^\/(\d{8})\/(\d{6,10})\/(\d{3})\/[a-z0-9][a-z0-9-]{0,180}\.jpg$/i);
    const keys=[...u.searchParams.keys()],required=["bg-color","format","key","metadata","quality","v","width"];
    if(!m||keys.length!==required.length||required.some(k=>u.searchParams.getAll(k).length!==1)||
       u.searchParams.get("bg-color")!=="#f5f5f5"||u.searchParams.get("format")!=="auto"||u.searchParams.get("metadata")!=="c2p")return null;
    const preset=u.searchParams.get("key"),quality=u.searchParams.get("quality"),version=u.searchParams.get("v")??"",width=dim(u.searchParams.get("width"));
    if(!(preset==="productTile_slideShowThumbnail-DESKTOP"&&quality==="80"||preset==="productTile_mainImage-DESKTOP"&&quality==="90")||
       !/^[a-f0-9]{32}$/i.test(version)||width===null)return null;
    return {retailer,article:m[1],family:m[1]+"/"+m[2],view:m[3],key:key+"?v="+version,width,height:null,packshot:false,version};
  }
  if(retailer==="converse"){
    const m=u.pathname.match(/^(\/dw\/image\/v2\/BJJF_PRD)?(\/on\/demandware\.static\/-\/Sites-cnv-master-catalog-we\/default\/dw[a-f0-9]{8}\/images\/([a-z])_(\d{2,3})\/([a-z0-9]{5,12})_([a-z])_(\d{2,3})X1\.jpg)$/i);
    if(!m||m[3].toLowerCase()!==m[6].toLowerCase()||m[4]!==m[7])return null;
    let width:number|null=null;
    if(m[1]){
      width=dim(u.searchParams.get("sw"));
      if([...u.searchParams.keys()].length!==2||u.searchParams.get("strip")!=="false"||width===null)return null;
    }else if(u.search)return null;
    return {retailer,article:m[5].toUpperCase(),view:m[3].toUpperCase()+"_"+m[4],key:u.origin+m[2],width,height:null,packshot:false};
  }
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
  if(asset.retailer==="dickies"||asset.retailer==="sarenza"||asset.retailer==="brooksbrothers"||asset.retailer==="clarks")return cataloguePhotoLabel({...asset,retailer:asset.retailer},page);
  if(asset.retailer==="lee"||asset.retailer==="wrangler"||asset.retailer==="primark")return denimPrimarkPhotoLabel({...asset,retailer:asset.retailer},page);
  if(asset.retailer==="converse"&&asset.article==="M7652C"&&extraArticle(page)?.article==="M7652C_120"){
    if(asset.key.endsWith("/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg")||asset.key.endsWith("/dw21b31ca9/images/a_08/M7652C_A_08X1.jpg"))return "product only side view";
    if(asset.key.endsWith("/dw6c727d8e/images/f_08/M7652C_F_08X1.jpg"))return "product only rear view";
  }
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

// The ONLY gallery's opaque colour folder cannot be inferred from a page's
// numeric colour code. Require one coherent explicitly anchored family.
export function coherentOnlyPhotoAnchors(values:readonly string[],page:URL):boolean{
  const article=extraArticle(page);
  if(article?.retailer!=="only")return true;
  const assets:ExtraAsset[]=[];
  for(const value of values){
    try{const asset=extraPublishedAsset(new URL(value,page));if(asset?.retailer==="only")assets.push(asset);}catch{/* invalid source */}
  }
  return assets.length>0&&assets.every(asset=>asset.article===article.article.split("_")[0])&&new Set(assets.map(asset=>asset.family)).size===1;
}
