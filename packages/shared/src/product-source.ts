import {pullbearInvalidSelection,pullbearColourParameter,pullbearArticlePath} from "./pullbear-selection.ts";
import { hackettStyle, hackettSelection, hackettArticlePath, hackettComparisonColour } from "./hackett-selection.ts";
import { columbiaStyle, columbiaSelection, columbiaSizeNavigation } from "./columbia-selection.ts";
// An optional source reference for manual or automatic wardrobe entry.
// This function does not fetch the link and is not a server-side allowlist.
// Narrowly scoped, observed retailer product URLs. Ignore only navigation
// context, never a parameter that can select another article/colour.
function queryKeys(url:URL):string[]{
  const keys:string[]=[];url.searchParams.forEach((_value,key)=>keys.push(key));return keys;
}
function jbcProductCode(url:URL):{article:string;number:string;colour:string}|null{
  if(!["www.jbc.be","jbc.be"].includes(url.hostname))return null;
  const match=url.pathname.match(/\/(\d{6})([a-z]{3})\.html$/i);
  return match?{article:(match[1]+match[2]).toUpperCase(),number:match[1],colour:match[2].toUpperCase()}:null;
}
function redundantJbcColour(url:URL,key:string):boolean{
  const code=jbcProductCode(url);
  return !!code&&new RegExp("^dwvar_"+code.number+"(?:[a-z]{3})?_(?:color|colour)$","i").test(key)&&
    (key.toLowerCase()===("dwvar_"+code.number+"_color").toLowerCase()||
     key.toLowerCase()===("dwvar_"+code.article+"_color").toLowerCase()||
     key.toLowerCase()===("dwvar_"+code.number+"_colour").toLowerCase()||
     key.toLowerCase()===("dwvar_"+code.article+"_colour").toLowerCase())&&
    url.searchParams.getAll(key).length===1&&url.searchParams.get(key)?.toUpperCase()===code.colour;
}
function jbcSelectedArticle(url:URL):string|null{
  const code=jbcProductCode(url);
  const variants=queryKeys(url).filter(key=>/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key));
  return code&&variants.length<=1&&variants.every(key=>redundantJbcColour(url,key))?code.article:null;
}
function mayerlineProductCode(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||!["mayerline.be","www.mayerline.be"].includes(page.hostname))return null;
  const match=page.pathname.match(/^\/nl-be\/(?:shop-mayerline|shop-ameline|shop-op-categorie)\/onze-collectie\/[a-z0-9-]{1,100}\/[a-z0-9-]{1,180}\/(\d{6}[a-z]{3})(?:\d{2}|XS|S|M|L|XL|XXL)?\.html$/i);
  return match?.[1].toUpperCase()??null;
}

// Compare only a redundant, exact colour selection on the observed path.
// Tracking parameters are not product selectors; every other query key is.
function mayerlineProductKeys(page:URL):string[]{
  const keys:string[]=[];
  page.searchParams.forEach((_value,key)=>{if(!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key))keys.push(key);});
  return keys;
}
function mayerlineRedundantColour(page:URL,key:string):boolean{
  const article=mayerlineProductCode(page);
  if(!article)return false;
  const keys=mayerlineProductKeys(page);
  if(keys.length!==1||keys[0]!==key||page.searchParams.getAll(key).length!==1)return false;
  const full=page.pathname.split("/").pop()?.replace(/\.html$/i,"").toUpperCase()??"";
  const variant=key.match(/^dwvar_([a-z0-9]+)_color$/i)?.[1]?.toUpperCase();
  return (variant===article.slice(0,6)||variant===full)&&page.searchParams.get(key)?.toUpperCase()===article.slice(6);
}
// OLYMP's observed locale-specific article route has an eight-digit
// product/colour identifier; the optional breadcrumb is not identity.
function olympArticlePath(url:URL):string|null{
  if(!["www.olymp.com","olymp.com"].includes(url.hostname))return null;
  const match=url.pathname.match(/^\/([a-z]{2}_[a-z]{2})(?:\/[a-z0-9][a-z0-9-]{0,100}){0,6}\/p\/(\d{8})\/?$/i);
  if(!match||url.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search)$/i.test(part)))return null;
  return "/"+match[1].toLowerCase()+"/p/"+match[2];
}
function seidenstickerProductPath(url:URL):boolean{
  return ["www.seidensticker.com","seidensticker.com"].includes(url.hostname)&&/^\/[a-z]{2}\/[a-z]{2}\/[a-z0-9][a-z0-9-]{2,180}-\d{3,8}-\d{3,6}\/?$/i.test(url.pathname);
}
function seidenstickerNavigation(url:URL,key:string,value:string):boolean{
  if(!seidenstickerProductPath(url))return false;
  switch(key){
    case "emcs0":return /^\d{1,3}$/.test(value);
    case "emcs1":return value==="Produktdetailseite";
    case "emcs2":case "emcs3":return /^\d{2}\.\d{6}$/.test(value);
    case "page":return /^[1-9]\d{0,3}$/.test(value);
    case "refUid":return /^[a-z0-9-]{1,100}$/i.test(value);
    default:return false;
  }
}

function eternaArticle(url:URL):string|null{
  if(!["eterna.de","www.eterna.de"].includes(url.hostname))return null;
  return url.pathname.match(/^\/[a-z0-9-]{3,220}-(\d{4}[a-z][a-z0-9]{3}(?:\d{3})?\d{2})\/?$/i)?.[1]?.toLowerCase()??null;
}
function pumaProductPath(url:URL):boolean{
  return url.hostname==="eu.puma.com"&&/^\/[a-z]{2}\/[a-z]{2}\/pd\/[a-z0-9-]{3,180}\/\d{6}\/?$/i.test(url.pathname);
}
function pumaSwatchParameter(url:URL,key:string):boolean{
  return key==="swatch"&&pumaProductPath(url)&&url.searchParams.getAll(key).length===1&&/^\d{2}$/.test(url.searchParams.get(key)??"");
}
function patagoniaProductPath(url:URL):boolean{
  return url.hostname==="eu.patagonia.com"&&/^\/[a-z]{2}\/[a-z]{2}\/product\/[a-z0-9-]{3,180}\/\d{5,6}\.html$/i.test(url.pathname);
}
// Foot Locker publishes both descriptive and tilde routes for the same
// colour-specific twelve-digit product number, in the same storefront.
function footLockerArticlePath(url:URL):string|null{
  if(!["www.footlocker.be","footlocker.be"].includes(url.hostname))return null;
  const m=url.pathname.match(/^\/([a-z]{2})\/product\/(?:~|[a-z0-9][a-z0-9-]{2,180})\/(\d{12})\.html$/i);
  return m?"/"+m[1]+"/product/~/"+m[2]+".html":null;
}
function bossProductPath(url:URL):boolean{
  return ["hugoboss.com","www.hugoboss.com"].includes(url.hostname)&&/^\/[a-z]{2}(?:\/[a-z]{2})?\/[a-z0-9-]{1,200}\/hbeu\d{8}_\d{3}\.html$/i.test(url.pathname);
}

// Zara publishes numeric v1 product selectors. Preserve the selector;
// it is not marketing data. Same-locale slug redirects may retain the
// exact eight-digit article identifier, but not a different v1 or locale.
function zaraArticlePath(url:URL):string|null{
  if(!["www.zara.com","zara.com"].includes(url.hostname))return null;
  const match=url.pathname.match(/^\/([a-z]{2}\/[a-z]{2})\/[a-z0-9][a-z0-9-]{0,220}-p(\d{8})\.html$/i);
  return match?"/"+match[1].toLowerCase()+"/p"+match[2]+".html":null;
}
function zaraVariantParameter(url:URL,key:string):boolean{
  return !!zaraArticlePath(url)&&key==="v1"&&url.searchParams.getAll(key).length===1&&/^[1-9]\d{5,11}$/.test(url.searchParams.get(key)??"");
}

// Zalando article URLs encode the selected colour in the full article SKU.
// A single ordinary clothing-size selector does not change the wardrobe's colour identity.
function zalandoArticleSku(url:URL):string|null{
  if(url.protocol!=="https:"||url.username||url.password||url.port||
    !(url.hostname==="fr.zalando.be"||/^(?:www\.)?zalando\.(?:be|nl|de|fr|com)$/.test(url.hostname)))return null;
  return url.pathname.match(/^\/[a-z0-9][a-z0-9-]{2,220}-([a-z0-9]{9}-[a-z0-9]{3})\.html$/i)?.[1]?.toUpperCase()??null;
}
// The Belgian storefront publishes the same colour-specific SKU in Dutch
// and French. Compare only exact Belgian article routes; never rewrite a
// request URL, switch country, or retry a refusal via another language.
function zalandoComparisonHost(url:URL):string{
  const host=url.hostname.replace(/^www\./, "");
  return host==="fr.zalando.be"&&zalandoArticleSku(url)?"zalando.be":host;
}
function zalandoSizeNavigation(url:URL,key:string):boolean{
  return !!zalandoArticleSku(url)&&key==="size"&&url.searchParams.getAll(key).length===1&&/^(?:[1-9]\d{0,2}(?:\.5)?|XS|S|M|L|XL|XXS|XXL|XXXL|[2-6]XL)$/.test(url.searchParams.get(key)??"");
}

// Observed colour-specific Lacoste article links. Size is navigation only
// after the colour has been established from a valid URL.
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
type LacosteRoute={model:string;colour:string|null;prefix:string};
function lacosteProductRoute(page:URL):LacosteRoute|null{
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
function lacosteArticlePath(page:URL):string|null{
  const route=lacosteSelection(page);
  return route?.colour?route.prefix+route.model+"-00-"+route.colour+".html":null;
}
function lacosteSizeNavigation(page:URL,key:string):boolean{
  return key==="size"&&!!lacosteSelection(page)?.colour&&page.searchParams.has(key);
}
function lacosteColourParameter(page:URL,key:string):boolean{
  return key==="color"&&!!lacosteArticlePath(page)&&page.searchParams.has(key);
}

// Observed colour-specific COS and Levi's PDP identifiers. Preserve storefront
// and all variant query parameters; a different colour/article is not an alias.
function safeProductHost(page:URL,hosts:readonly string[]):boolean{
  return page.protocol==="https:"&&!page.username&&!page.password&&!page.port&&hosts.includes(page.hostname)&&!/%(?:2f|5c|00|2e)/i.test(page.pathname)&&!page.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search|blog)$/i.test(part));
}
function cosArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["cos.com","www.cos.com"]))return null;
  const match=page.pathname.match(/^\/(en-(?:eu(?:-e)?|nl))(?:\/[a-z0-9][a-z0-9-]{0,80}){2,7}\/product\/[a-z0-9][a-z0-9-]{2,180}-(\d{10})\/?$/i);
  return match?"/"+match[1].toLowerCase()+"/product/"+match[2]:null;
}
function levisArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["levi.com","www.levi.com"]))return null;
  const match=page.pathname.match(/^\/(BE\/(?:nl_BE|fr_BE|en))(?:\/[a-z0-9][a-z0-9-]{0,150}){0,8}\/p\/([a-z0-9]{9})\/?$/i);
  if(!match||!/[0-9]/.test(match[2])||page.pathname.split("/").some(part=>part.toLowerCase()==="c"))return null;
  return "/"+match[1].toLowerCase()+"/p/"+match[2].toUpperCase();
}

// Diesel embeds style, wash and colour in the full Belgian article ID.
function dieselArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["be.diesel.com"]))return null;
  const match=page.pathname.match(/^\/(en|fr)\/[a-z0-9][a-z0-9-]{0,80}\/[a-z0-9][a-z0-9-]{2,180}\/([A-Z]\d{5}[A-Z0-9]{5}[A-Z0-9]{2,3})\.html$/);
  return match?"/"+match[1]+"/article/"+match[2]:null;
}
// Only the observed Belgian 574 family. The parent style selector must be
// tied to the exact parent ID; width/size-specific article paths stay distinct.
function newBalanceProductRoute(page:URL):{parent:string|null;style:string|null;prefix:string}|null{
  if(!safeProductHost(page,["newbalance.be","www.newbalance.be"]))return null;
  const match=page.pathname.match(/^\/(?:fr|nl|en)\/pd\/574\/((?:U|ML|WL)574)(?:V2-(\d{5})|([A-Z0-9]{2,5})-[A-Z]{1,2}-\d{2,3})\.html$/);
  if(!match)return null;
  return {parent:match[2]?match[1]+"V2-"+match[2]:null,style:match[3]?match[1]+match[3]:null,prefix:match[1]};
}
function newBalanceStyleParameter(page:URL,key:string):boolean{
  const route=newBalanceProductRoute(page);
  return !!route?.parent&&key==="dwvar_"+route.parent+"_style"&&page.searchParams.getAll(key).length===1&&new RegExp("^"+route.prefix+"[A-Z0-9]{2,5}$").test(page.searchParams.get(key)??"");
}
function newBalanceSelection(page:URL):{style:string|null}|null{
  const route=newBalanceProductRoute(page);
  if(!route)return null;
  const keys=[...page.searchParams.keys()].filter(key=>!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key));
  if(keys.length===0)return {style:route.style};
  return keys.length===1&&newBalanceStyleParameter(page,keys[0])?{style:page.searchParams.get(keys[0])}:null;
}

// Torfs publishes a six-digit colour article and two extra size digits.
// Keep the full source URL, but compare the wardrobe's colour article.
function torfsArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["torfs.be","www.torfs.be"]))return null;
  const match=page.pathname.match(/^\/(nl)(?:\/[a-z0-9][a-z0-9-]{0,100}){1,8}\/(\d{6})(?:\d{2})?\.html$/i);
  return match?"/"+match[1].toLowerCase()+"/article/"+match[2]:null;
}
// Carhartt's observed EU SKU includes style, colour, size and fit. Retain
// the complete SKU; a different size/colour is not an implicit alias.
function carharttArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["carhartt.com","www.carhartt.com"]))return null;
  const match=page.pathname.match(/^\/en-eu\/p\/(?:[a-z0-9][a-z0-9-]{2,180}\/)?(\d{6}-[A-Z0-9]{3}(?:XS|S|M|L|XL|2XL)REG)\/?$/);
  return match?"/en-eu/p/"+match[1]:null;
}
// The public Fred Perry EU and UK URLs repeat the full style before the
// colour code. Never compare across storefronts or truncate that colour.
function fredPerryArticlePath(page:URL):string|null{
  if(!safeProductHost(page,["fredperry.com","www.fredperry.com"]))return null;
  const match=page.pathname.match(/^\/(eu\/)?(?:[a-z0-9][a-z0-9-]{0,100}\/){0,5}([a-z]\d{2,5})-\2-([a-z0-9]{3})\.html$/i);
  if(!match||/^\/[a-z]{2}(?:-[a-z]{2})?\//i.test(page.pathname)&&!match[1])return null;
  return "/"+(match[1]?"eu/":"")+"article/"+match[2].toUpperCase()+"-"+match[3].toUpperCase();
}

// Observed Belgian Lee/Wrangler jeans routes carry a full colour article.
// Keep retailer and locale separate; only known merchandising navigation is ignored.
function denimArticlePath(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||page.hash||!["eu.lee.com","eu.wrangler.com"].includes(page.hostname))return null;
  if(page.pathname.split("/").some(s=>/^(?:account|login|search|cart|checkout)$/i.test(s)))return null;
  const match=page.pathname.match(/^\/(be-nl)\/shop\/(?:[a-z0-9][a-z0-9-]{0,100}\/){1,6}[a-z0-9][a-z0-9-]{1,140}-jean-in-[a-z0-9][a-z0-9-]{0,80}-(\d{9})\.html$/i);
  return match?"/"+match[1].toLowerCase()+"/article/"+match[2]:null;
}
function denimNavigation(url:URL,key:string):boolean{
  const values=url.searchParams.getAll(key);
  return key==="merchCategory"&&!!denimArticlePath(url)&&values.length===1&&/^(?:c\d{6}|slot)$/.test(values[0]);
}

function navigationParameter(url:URL,key:string):boolean{
  if(zalandoSizeNavigation(url,key)||lacosteSizeNavigation(url,key)||denimNavigation(url,key)||columbiaSizeNavigation(url,key))return true;
  const values=url.searchParams.getAll(key);
  if(values.length!==1)return false;
  if(bossProductPath(url)&&key.toLowerCase()==="tduid"&&/^[a-f0-9]{32}$/i.test(values[0]))return true;
  // ETERNA's number combines an exact article/colour code with collar size.
  // Strip it only when the embedded article agrees with the path.
  if(eternaArticle(url)&&key==="number"){
    const m=values[0].match(/^(\d{4}\.[a-z][a-z0-9]{3}\.(?:\d{3}\.)?\d{2})-\d{2,3}$/i);
    return !!m&&m[1].replace(/\./g,"").toLowerCase()===eternaArticle(url);
  }
  if(torfsArticlePath(url)&&key==="cgid")return /^[a-z0-9-]{1,100}$/i.test(values[0]);
  if(patagoniaProductPath(url)&&key==="cgid")return /^[a-z0-9-]{1,100}$/i.test(values[0]);
  if(seidenstickerNavigation(url,key,values[0]))return true;
  if(jbcProductCode(url)&&key.toLowerCase()==="cgid")return /^\d{1,12}$/.test(values[0]);
  return ["asos.com","www.asos.com"].includes(url.hostname)&&/\/prd\/\d{6,12}\/?$/i.test(url.pathname)&&
    /^(?:ctaref|featureref1)$/i.test(key)&&/^[a-z0-9._ -]{1,100}$/i.test(values[0]);
}
function redundantProductParameter(url:URL,key:string):boolean{
  return (!!jbcSelectedArticle(url)&&redundantJbcColour(url,key))||mayerlineRedundantColour(url,key)||lacosteColourParameter(url,key);
}

export function normalizeProductSourceUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const source = new URL(value.trim());
    if (source.protocol !== "https:" || source.username || source.password || source.port) return null;
    if(pullbearInvalidSelection(source)||newBalanceProductRoute(source)&&!newBalanceSelection(source)||columbiaStyle(source)&&!columbiaSelection(source))return null;
    const hackettSource=new URL(source.href);hackettSource.hash="";
    if(hackettStyle(hackettSource)&&!hackettSelection(hackettSource))return null;
    const keys: string[] = [];
    source.searchParams.forEach((_value,key) => keys.push(key));
    for (const key of keys) {
      if (!/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)&&!pumaSwatchParameter(source,key)&&!zaraVariantParameter(source,key)&&!newBalanceStyleParameter(source,key)&&!pullbearColourParameter(source,key)) source.searchParams.delete(key);
    }
    source.hash = "";
    return source.href;
  } catch { return null; }
}


// Native automatic imports must not silently switch a product variant.
// Retain known product selectors and strip only well-known marketing tags;
// unknown selectors, credentials and opaque/sensitive query values fail closed.
// Manual link retention can still use normalizeProductSourceUrl.
export function normalizePrivateImportRequestUrl(value: unknown): string | null {
  if(typeof value!=="string"||value.length>2048)return null;
  try {
    const url=new URL(value.trim());
    if(url.protocol!=="https:"||url.username||url.password||url.port||
       url.hash&&url.hash!=="#"||/%(?:2f|5c|00|2e)/i.test(url.pathname))return null;
    if(pullbearInvalidSelection(url)||lacosteProductRoute(url)&&!lacosteSelection(url)||newBalanceProductRoute(url)&&!newBalanceSelection(url)||columbiaStyle(url)&&!columbiaSelection(url)||hackettStyle(url)&&!hackettSelection(url))return null;
    const keys:string[]=[];
    url.searchParams.forEach((_value,key)=>keys.push(key));
    const selectors=new Set<string>();
    for(const key of keys){
      if(/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)||navigationParameter(url,key)){
        url.searchParams.delete(key);continue;
      }
      const normalizedKey=key.toLowerCase();
      if(selectors.has(normalizedKey))return null;
      selectors.add(normalizedKey);
      if((!/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)&&!pumaSwatchParameter(url,key)&&!zaraVariantParameter(url,key)&&!newBalanceStyleParameter(url,key)&&!pullbearColourParameter(url,key))||
         url.searchParams.getAll(key).length!==1||
         !/^[a-z0-9._ -]{1,100}$/i.test(url.searchParams.get(key)??""))return null;
    }
    url.hash="";
    return url.href;
  }catch{return null;}
}

// A canonical www/non-www or trailing-slash redirect must not make a retry
// look like a different garment. Exact product selectors still matter.
export function sameProductSourceUrl(a:unknown,b:unknown):boolean {
  const x=normalizeProductSourceUrl(a),y=normalizeProductSourceUrl(b);
  if(!x||!y)return false;
  const left=new URL(x),right=new URL(y);
  const canonical=(url:URL)=>{
    const query=new URLSearchParams(url.search);
    for(const key of queryKeys(url))if(redundantProductParameter(url,key)||hackettComparisonColour(url,key))query.delete(key);
    query.sort();
    return zalandoComparisonHost(url)+(pullbearArticlePath(url)??olympArticlePath(url)??footLockerArticlePath(url)??zaraArticlePath(url)??zalandoArticleSku(url)??lacosteArticlePath(url)??cosArticlePath(url)??levisArticlePath(url)??dieselArticlePath(url)??torfsArticlePath(url)??carharttArticlePath(url)??fredPerryArticlePath(url)??denimArticlePath(url)??hackettArticlePath(url)??url.pathname.replace(/\/$/,""))+"?"+query.toString();
  };
  return canonical(left)===canonical(right);
}

// Check the returned source against the exact user-directed request before
// applying imported details or decoding a photo. Keep this stricter than
// manual link retention: unknown selectors and malformed links fail closed.
// Independent seller imports still return the requested product as sourceUrl;
// matchedSourceUrl is provenance, not a substitute for the requested identity.
export function matchesImportedProductRequest(request:unknown,response:unknown):boolean {
  if(!response||typeof response!=="object"||!("sourceUrl" in response))return false;
  const expected=normalizePrivateImportRequestUrl(request);
  const returned=normalizePrivateImportRequestUrl(response.sourceUrl);
  return !!expected&&!!returned&&sameProductSourceUrl(expected,returned);
}
