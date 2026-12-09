import { finalMediaPath, finalMediaAsset, finalPageAsset, finalPhotoLabel } from "./final-retailer.ts";
import { footwearMediaHost, footwearMediaAsset, footwearPageAsset, footwearPhotoLabel } from "./footwear-retailer.ts";
import { remainingMediaPath, remainingMediaAsset, remainingPageAsset, remainingPhotoLabel } from "./remaining-retailer-media.ts";
import { northFaceMediaHost, northFaceMediaAsset, northFacePageAsset } from "./outdoor-retailer.ts";
import { primarkMediaPath, primarkMediaAsset, primarkPageAsset, primarkPhotoLabel } from "./catalog-retailer.ts";
import { denimMediaHost, denimMediaAsset, denimPageAsset } from "./denim-retailer.ts";
// Observed Belgian storefronts: exact product/colour article and published
// media identity. Do not generate gallery URLs or infer view types globally.
type Asset={article:string;key:string;width:number|null;view:string;cropped:boolean;thumbnail?:boolean};
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash;
export const dickiesStorefront=(u:URL)=>["dickies.eu","www.dickies.eu"].includes(u.hostname);
export function dickiesArticle(u:URL):string|null{
  if(!safe(u)||!dickiesStorefront(u))return null;
  return u.pathname.match(/^\/(?:en|nl|fr)-be\/products\/[a-z0-9][a-z0-9-]{2,160}-(dk0a[a-z0-9]{7})1-[a-z0-9][a-z0-9-]{0,40}\/?$/i)?.[1]?.toUpperCase()??null;
}
export function nextArticle(u:URL):string|null{
  if(!safe(u)||!["nextdirect.com","www.nextdirect.com"].includes(u.hostname))return null;
  return u.pathname.match(/^\/be\/(?:en|nl|fr)\/style\/(?:su|sv)\d{6}\/([a-z]\d{5}|[a-z]{2}\d{4})\/?$/i)?.[1]?.toUpperCase()??null;
}
export const followupMediaHost=(u:URL)=>dickiesStorefront(u)||u.hostname==="xcdn.next.co.uk"||denimMediaHost(u)||primarkMediaPath(u)||northFaceMediaHost(u)||remainingMediaPath(u)||footwearMediaHost(u)||finalMediaPath(u);
export function followupMediaAsset(u:URL):Asset|null{
  if(!safe(u)||!followupMediaHost(u)||[...u.searchParams.keys()].some(k=>u.searchParams.getAll(k).length!==1))return null;
  if(finalMediaPath(u))return finalMediaAsset(u);
  if(footwearMediaHost(u))return footwearMediaAsset(u);
  if(remainingMediaPath(u))return remainingMediaAsset(u);
  if(primarkMediaPath(u))return primarkMediaAsset(u);
  if(northFaceMediaHost(u))return northFaceMediaAsset(u);
  if(denimMediaHost(u))return denimMediaAsset(u);
  if(dickiesStorefront(u)){
    const m=u.pathname.match(/^\/cdn\/shop\/files\/(dk0a[a-z0-9]{7})-(\d{1,2})\.jpg$/i);
    if(!m||[...u.searchParams.keys()].some(k=>!["v","width","height","crop"].includes(k)))return null;
    const version=u.searchParams.get("v"),width=u.searchParams.get("width"),height=u.searchParams.get("height"),crop=u.searchParams.get("crop");
    const dimension=(v:string|null)=>v===null||/^[1-9]\d{0,3}$/.test(v)&&Number(v)<=5760;
    if(version!==null&&!/^\d{1,16}$/.test(version)||!dimension(width)||!dimension(height)||crop!==null&&(crop!=="center"||width===null||height===null)||height!==null&&width===null)return null;
    // Preserve the published asset version. A crop is not an original view.
    const key=new URL(u.origin+u.pathname);
    if(version!==null)key.searchParams.set("v",version);
    return {article:m[1].toUpperCase(),view:m[2],key:key.href,width:width===null?null:Number(width),cropped:crop!==null||height!==null};
  }
  const m=u.pathname.match(/^\/common\/items\/default\/default\/itemimages\/3_4Ratio\/product\/lge\/([a-z]\d{5}|[a-z]{2}\d{4})s(\d{1,2})?\.jpg$/i);
  if(!m||[...u.searchParams.keys()].some(k=>k!=="im"))return null;
  const im=u.searchParams.get("im"),resize=im?.match(/^Resize,width=([1-9]\d{0,3})$/);
  if(im!==null&&(!resize||Number(resize[1])>5760))return null;
  return {article:m[1].toUpperCase(),view:m[2]??"",key:u.origin+u.pathname,width:resize?Number(resize[1]):null,cropped:false};
}
export function followupPageAsset(u:URL,page:URL):Asset|null{
  if(finalMediaPath(u))return finalPageAsset(u,page);
  if(footwearMediaHost(u))return footwearPageAsset(u,page);
  if(remainingMediaPath(u))return remainingPageAsset(u,page);
  if(primarkMediaPath(u))return primarkPageAsset(u,page);
  if(northFaceMediaHost(u))return northFacePageAsset(u,page);
  if(denimMediaHost(u))return denimPageAsset(u,page);
  const expected=dickiesStorefront(u)?dickiesArticle(page):nextArticle(page),asset=followupMediaAsset(u);
  return expected&&asset?.article===expected?asset:null;
}
export function followupFullSize(asset:Asset):boolean{
  if(asset.cropped||asset.thumbnail)return false;
  // Next's published portrait ratio needs at least 750px width to meet
  // the existing 1000px long-side gate. Actual binary validation remains.
  return asset.width===null||asset.width>=(asset.key.startsWith("https://xcdn.next.co.uk/")?750:600);
}
export function followupPhotoLabel(u:URL,page:URL):string{
  if(finalMediaPath(u))return finalPhotoLabel(u,page);
  if(footwearMediaHost(u))return footwearPhotoLabel(u,page);
  if(remainingMediaPath(u))return remainingPhotoLabel(u,page);
  if(primarkMediaPath(u))return primarkPhotoLabel(u,page);
  const a=followupPageAsset(u,page);
  if(a&&u.hostname==="imageseu.lee.com"&&a.article==="112118455")return a.view==="1"?"on model":a.view==="2"?"on model front view":"";
  // These view labels apply ONLY to the one observed Next product, not
  // to other products or an entire numeric view convention.
  if(!a||u.hostname!=="xcdn.next.co.uk"||a.article!=="F30002"||!/^\/be\/(?:en|nl|fr)\/style\/su620384\/f30002\/?$/i.test(page.pathname))return "";
  return a.view==="7"?"product only front view":a.view===""||a.view==="2"?"on model":a.view==="8"?"detail photo":"";
}
