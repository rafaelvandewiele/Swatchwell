// Individually observed Belgian article and gallery routes. This module
// never requests or synthesises URLs and confers no release permission.
export type DenimPrimarkRetailer="lee"|"wrangler"|"primark";
export type DenimPrimarkArticle={retailer:DenimPrimarkRetailer;article:string};
export type DenimPrimarkAsset=DenimPrimarkArticle&{key:string;width:number|null;height:number|null;packshot:boolean;view:string};
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
export function denimPrimarkArticle(page:URL):DenimPrimarkArticle|null{
  if(!safe(page)||page.pathname.length>500||page.pathname.split("/").some(s=>/^(?:account|login|search|cart|checkout)$/i.test(s)))return null;
  if(page.hostname==="eu.lee.com"||page.hostname==="eu.wrangler.com"){
    const m=page.pathname.match(/^\/be-nl\/shop\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}[a-z0-9][a-z0-9-]{1,140}-jean-in-[a-z0-9][a-z0-9-]{0,80}-(\d{9})\.html$/i);
    return m?{retailer:page.hostname==="eu.lee.com"?"lee":"wrangler",article:m[1]}:null;
  }
  if(!["primark.com","www.primark.com"].includes(page.hostname))return null;
  const m=page.pathname.match(/^\/(?:nl|fr)-be\/p\/[a-z0-9][a-z0-9-]{2,180}-(\d{12})\/?$/i);
  return m?{retailer:"primark",article:m[1]}:null;
}
export function denimMerchNavigation(page:URL,key:string):boolean{
  const article=denimPrimarkArticle(page),values=page.searchParams.getAll(key);
  return !!article&&article.retailer!=="primark"&&key==="merchCategory"&&values.length===1&&/^(?:c\d{6}|slot)$/.test(values[0]);
}
export function denimPrimarkMediaRetailer(url:URL):DenimPrimarkRetailer|null{
  if(url.hostname==="imageseu.lee.com")return "lee";
  if(url.hostname==="imageseu.wrangler.com")return "wrangler";
  if(url.hostname==="cdn.media.amplience.net"&&url.pathname.startsWith("/i/primark/"))return "primark";
  return null;
}
export function denimPrimarkPublishedAsset(url:URL):DenimPrimarkAsset|null{
  const retailer=denimPrimarkMediaRetailer(url);
  if(!retailer||!safe(url))return null;
  if(retailer==="primark"){
    const m=url.pathname.match(/^\/i\/primark\/(\d{12})_(\d{2})$/);
    return m&&!url.search?{retailer,article:m[1],view:m[2],key:url.href,width:null,height:null,packshot:false}:null;
  }
  const tenant=retailer==="lee"?"EULee":"EUWrangler";
  const m=url.pathname.match(/^\/is\/image\/(EULee|EUWrangler)\/(\d{9})_(\d{1,2})$/);
  const keys:string[]=[];url.searchParams.forEach((_value,key)=>keys.push(key));
  // The documented SMALL preset is deliberately rejected. The large
  // preset's actual raster dimensions must still pass the binary gate.
  const preset="$PDP24-XXLARGE$";
  if(!m||m[1]!==tenant||keys.length!==2||url.searchParams.getAll(preset).length!==1||url.searchParams.get(preset)!==""||url.searchParams.getAll("fit").length!==1||url.searchParams.get("fit")!=="crop")return null;
  return {retailer,article:m[2],view:m[3],key:url.origin+url.pathname+"?"+preset+"&fit=crop",width:null,height:null,packshot:false};
}
export function denimPrimarkPhotoLabel(asset:DenimPrimarkAsset,page:URL):string{
  const article=denimPrimarkArticle(page);
  // Only an individually inspected historical photo, not a universal view
  // convention. In particular no label is assigned to other articles' _05.
  if(article?.retailer==="primark"&&article.article==="991183046804"&&asset.retailer==="primark"&&asset.article===article.article&&asset.view==="05")return "product only front view";
  return "";
}
