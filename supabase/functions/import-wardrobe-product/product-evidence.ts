import {invalidOpaqueModelSelection,opaqueModelComparisonPath} from "./opaque-retailer-models.ts";
export {zalandoArticleSku} from "./zalando-link-policy.ts";
import {zalandoArticleSku,zalandoSizeNavigation,invalidBelgianZalandoSelection} from "./zalando-link-policy.ts";
import {invalidStorefrontSelection,storefrontSizeNavigation,storefrontComparisonPath} from "./storefront-selection.ts";
import {invalidReviewedRetailerSelection,reviewedRetailerNavigation,reviewedRetailerComparisonPath} from "./reviewed-retailer-paths.ts";
import {invalidSelectedRetailer,selectedRetailerSizeNavigation,selectedRetailerComparisonPath,selectedRetailerComparisonParameter} from "./selected-retailer-article.ts";
// Pure helpers: no network requests and no retailer-script execution.
import {denimPrimarkArticle,denimMerchNavigation} from "./denim-primark-photo.ts";
export type ProductLinkRelation = "exact" | "path" | "unrelated" | "unknown";

export const isProductVariantParameter = (key: string) =>
  /^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|option_values|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key);

// Narrowly scoped, observed retailer product URLs. Ignore only navigation
// context, never a parameter that can select another article/colour.
function queryKeys(url:URL):string[]{
  const keys:string[]=[];url.searchParams.forEach((_value,key)=>keys.push(key));return keys;
}
export function jbcProductCode(url:URL):{article:string;number:string;colour:string}|null{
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
export function jbcSelectedArticle(url:URL):string|null{
  const code=jbcProductCode(url);
  const variants=queryKeys(url).filter(key=>/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|option_values|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key));
  return code&&variants.length<=1&&variants.every(key=>redundantJbcColour(url,key))?code.article:null;
}
// OLYMP's observed locale-specific article route has an eight-digit
// product/colour identifier; the optional breadcrumb is not identity.
export function olympArticlePath(url:URL):string|null{
  if(!["www.olymp.com","olymp.com"].includes(url.hostname))return null;
  const match=url.pathname.match(/^\/([a-z]{2}_[a-z]{2})(?:\/[a-z0-9][a-z0-9-]{0,100}){0,6}\/p\/(\d{8})\/?$/i);
  if(!match||url.pathname.split("/").some(part=>/^(?:account|cart|checkout|login|search)$/i.test(part)))return null;
  return "/"+match[1].toLowerCase()+"/p/"+match[2];
}
export function seidenstickerProductPath(url:URL):boolean{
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

export function eternaArticle(url:URL):string|null{
  if(!["eterna.de","www.eterna.de"].includes(url.hostname))return null;
  return url.pathname.match(/^\/[a-z0-9-]{3,220}-(\d{4}[a-z][a-z0-9]{3}(?:\d{3})?\d{2})\/?$/i)?.[1]?.toLowerCase()??null;
}
export function bossProductPath(url:URL):boolean{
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
export function zaraVariantParameter(url:URL,key:string):boolean{
  return !!zaraArticlePath(url)&&key==="v1"&&url.searchParams.getAll(key).length===1&&/^[1-9]\d{5,11}$/.test(url.searchParams.get(key)??"");
}

// PUMA's documented European product route uses a two-digit colour selector.
// Keep it opaque; do not infer a human-readable colour from this value.
function pumaProductPath(url:URL):boolean{
  return url.hostname==="eu.puma.com"&&/^\/[a-z]{2}\/[a-z]{2}\/pd\/[a-z0-9-]{3,180}\/\d{6}\/?$/i.test(url.pathname);
}
function pumaSwatchParameter(url:URL,key:string):boolean{
  return key==="swatch"&&pumaProductPath(url)&&url.searchParams.getAll(key).length===1&&/^\d{2}$/.test(url.searchParams.get(key)??"");
}
function invalidPumaSwatch(url:URL):boolean{
  return pumaProductPath(url)&&queryKeys(url).some(key=>key.toLowerCase()==="swatch"&&!pumaSwatchParameter(url,key));
}

// The previously observed Belgian 574 parent URL may carry a style
// selection tied to its exact parent article. Treat it as opaque identity.
function newBalanceParent(url:URL):{parent:string;prefix:string}|null{
  if(!["www.newbalance.be","newbalance.be"].includes(url.hostname))return null;
  const match=url.pathname.match(/^\/(?:fr|nl|en)\/pd\/574\/((?:U|ML|WL)574)V2-(\d{5})\.html$/);
  return match?{parent:match[1]+"V2-"+match[2],prefix:match[1]}:null;
}
function newBalanceStyleParameter(url:URL,key:string):boolean{
  const parent=newBalanceParent(url);
  return !!parent&&key==="dwvar_"+parent.parent+"_style"&&url.searchParams.getAll(key).length===1&&new RegExp("^"+parent.prefix+"[A-Z0-9]{2,5}$").test(url.searchParams.get(key)??"");
}
function conflictingRetailerSelectors(url:URL):boolean{
  const puma=pumaProductPath(url),nb=newBalanceParent(url);
  if(!puma&&!nb)return false;
  const keys=queryKeys(url);
  const own=keys.filter(key=>puma?/^swatch$/i.test(key):/^dwvar_.*_style$/i.test(key));
  if(!own.length)return false;
  return own.length!==1||!(puma?pumaSwatchParameter(url,own[0]):newBalanceStyleParameter(url,own[0]))||
    keys.some(key=>key!==own[0]&&/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|option_values|selectedcolor|dwvar_[a-z0-9-]+_(?:color|colour|style))$/i.test(key));
}

// Zalando article URLs encode the selected colour in the full article SKU.
// A single ordinary clothing-size selector does not change the wardrobe's colour identity.
// Foot Locker publishes a descriptive PDP path and an article-only "~"
// alias. The full article and locale must agree. Never rewrite a request or
// retry a refusal against another country.
function footLockerArticlePath(url:URL):string|null{
  if(url.protocol!=="https:"||url.username||url.password||url.port||
    !/^(?:www\.)?footlocker\.(?:be|nl|eu)$/.test(url.hostname))return null;
  const m=url.pathname.match(/^\/([a-z]{2})\/product\/(?:[a-z0-9][a-z0-9-]{2,180}|~)\/(\d{12})\.html$/i);
  return m?"/"+m[1].toLowerCase()+"/product/"+m[2]+".html":null;
}

// The Belgian storefront publishes the same colour-specific SKU in Dutch
// and French. Compare only exact Belgian article routes; never rewrite a
// request URL, switch country, or retry a refusal via another language.
function zalandoComparisonHost(url:URL):string{
  const host=url.hostname.replace(/^www\./, "");
  return host==="fr.zalando.be"&&zalandoArticleSku(url)?"zalando.be":host;
}

function denimArticlePath(url:URL):string|null{
  const article=denimPrimarkArticle(url);
  return article&&article.retailer!=="primark"?"/be-nl/article/"+article.article:null;
}
function navigationParameter(url:URL,key:string):boolean{
  if(zalandoSizeNavigation(url,key)||denimMerchNavigation(url,key)||selectedRetailerSizeNavigation(url,key)||reviewedRetailerNavigation(url,key)||storefrontSizeNavigation(url,key))return true;
  const values=url.searchParams.getAll(key);
  if(values.length!==1)return false;
  if(bossProductPath(url)&&key.toLowerCase()==="tduid"&&/^[a-f0-9]{32}$/i.test(values[0]))return true;
  // ETERNA's number combines an exact article/colour code with collar size.
  // Strip it only when the embedded article agrees with the path.
  if(eternaArticle(url)&&key==="number"){
    const m=values[0].match(/^(\d{4}\.[a-z][a-z0-9]{3}\.(?:\d{3}\.)?\d{2})-\d{2,3}$/i);
    return !!m&&m[1].replace(/\./g,"").toLowerCase()===eternaArticle(url);
  }
  if(seidenstickerNavigation(url,key,values[0]))return true;
  if(jbcProductCode(url)&&key.toLowerCase()==="cgid")return /^\d{1,12}$/.test(values[0]);
  return ["asos.com","www.asos.com"].includes(url.hostname)&&/\/prd\/\d{6,12}\/?$/i.test(url.pathname)&&
    /^(?:ctaref|featureref1)$/i.test(key)&&/^[a-z0-9._ -]{1,100}$/i.test(values[0]);
}
function redundantProductParameter(url:URL,key:string):boolean{
  return !!jbcSelectedArticle(url)&&redundantJbcColour(url,key);
}

export function hasMeaningfulProductVariant(url:URL):boolean{
  return queryKeys(url).some(key=>(isProductVariantParameter(key)||zaraVariantParameter(url,key)||pumaSwatchParameter(url,key)||newBalanceStyleParameter(url,key))&&!redundantProductParameter(url,key));
}

function relevantQuery(url: URL, ignoreParameter: (key: string) => boolean): string {
  const params = new URLSearchParams(url.search);
  for (const key of [...params.keys()]) {
    if (/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key) || ignoreParameter(key) || navigationParameter(url,key) || redundantProductParameter(url,key) || selectedRetailerComparisonParameter(url,key)) params.delete(key);
  }
  params.sort();
  return params.toString();
}

// A retailer may publish a www/non-www canonical URL. Never equate different
// retailer domains, paths, or colour-variant query parameters.
export function productLinkRelation(
  links: readonly unknown[], page: URL, ignoreParameter: (key: string) => boolean = () => false,
): ProductLinkRelation {
  if(invalidReviewedRetailerSelection(page)||invalidStorefrontSelection(page)||invalidBelgianZalandoSelection(page)||invalidOpaqueModelSelection(page))return "unrelated";
  let hasLink = false;
  let samePath = false;
  const host = (url: URL) => zalandoComparisonHost(url);
  const path = (url: URL) => olympArticlePath(url) ?? zaraArticlePath(url) ?? footLockerArticlePath(url) ?? denimArticlePath(url) ?? selectedRetailerComparisonPath(url) ?? reviewedRetailerComparisonPath(url) ?? storefrontComparisonPath(url) ?? opaqueModelComparisonPath(url) ?? zalandoArticleSku(url) ?? url.pathname.replace(/\/$/, "");
  const query = relevantQuery(page, ignoreParameter);
  for (const raw of links) {
    if (typeof raw !== "string" || !raw.trim() || raw.trim().startsWith("#")) continue;
    hasLink = true;
    try {
      const link = new URL(raw, page);
      if (link.protocol !== "https:" || link.username || link.password || link.port ||
          invalidReviewedRetailerSelection(link) || invalidStorefrontSelection(link) || invalidBelgianZalandoSelection(link) || invalidOpaqueModelSelection(link) || host(link) !== host(page) || path(link) !== path(page)) continue;
      samePath = true;
      if ((!link.hash || link.hash === page.hash) && relevantQuery(link, ignoreParameter) === query) return "exact";
    } catch { /* Invalid links are not evidence of product identity. */ }
  }
  return samePath ? "path" : hasLink ? "unrelated" : "unknown";
}

export interface ProductSelection<T> {
  product?: T;
  group?: T;
  matchedVariant: boolean;
  ambiguous: boolean;
  relation?: ProductLinkRelation;
}

// Prefer a unique, explicitly matching variant. Do not select a random child
// or use unrelated ProductGroups to enrich a standalone Product.
export function selectStructuredProduct<T>(
  direct: readonly T[], groups: readonly T[], variantsOf: (group: T) => readonly T[],
  relation: (item: T) => ProductLinkRelation,
): ProductSelection<T> {
  const parents = new Map<T, T>();
  for (const group of groups) for (const variant of variantsOf(group)) parents.set(variant, group);
  const variants = [...parents.keys()];
  const exact = (items: readonly T[]) => items.filter(item => relation(item) === "exact");
  const eligible = (items: readonly T[]) => items.filter(item => relation(item) !== "unrelated");
  const none = (ambiguous = false): ProductSelection<T> => ({ matchedVariant: false, ambiguous });
  const fromGroup = (group: T, ambiguous = variantsOf(group).length > 1): ProductSelection<T> => ({
    product: group, group, matchedVariant: false, ambiguous, relation: relation(group),
  });
  const fromDirect = (product: T): ProductSelection<T> => ({
    product, matchedVariant: false, ambiguous: false, relation: relation(product),
  });
  const matchingVariants = exact(variants);
  if (matchingVariants.length === 1) {
    const product = matchingVariants[0];
    return { product, group: parents.get(product), matchedVariant: true, ambiguous: false, relation: "exact" };
  }
  if (matchingVariants.length > 1) {
    const group = parents.get(matchingVariants[0])!;
    return matchingVariants.every(item => parents.get(item) === group) ? fromGroup(group, true) : none(true);
  }
  const matchingDirect = exact(direct);
  if (matchingDirect.length === 1) return fromDirect(matchingDirect[0]);
  if (matchingDirect.length > 1) return none(true);
  const matchingGroups = exact(groups);
  if (matchingGroups.length === 1) return fromGroup(matchingGroups[0]);
  if (matchingGroups.length > 1) return none(true);
  const possibleGroups = eligible(groups);
  if (possibleGroups.length === 1) return fromGroup(possibleGroups[0]);
  if (possibleGroups.length > 1) return none(true);
  const possibleDirect = eligible(direct);
  if (possibleDirect.length === 1 && direct.length === 1) return fromDirect(possibleDirect[0]);
  return none(possibleDirect.length > 1 || direct.length > 1);
}

// Shareable source references may retain variant identity, but not tracking,
// authentication, checkout or arbitrary query parameters.
export function productSourceUrl(value: string): string | null {
  if (value.length > 2048) return null;
  try {
    const source = new URL(value.trim());
    if (source.protocol !== "https:" || source.username || source.password || source.port || invalidPumaSwatch(source) || conflictingRetailerSelectors(source) || invalidSelectedRetailer(source) || invalidReviewedRetailerSelection(source) || invalidStorefrontSelection(source) || invalidBelgianZalandoSelection(source) || invalidOpaqueModelSelection(source)) return null;
    for (const key of [...source.searchParams.keys()]) if (!isProductVariantParameter(key)&&!zaraVariantParameter(source,key)&&!pumaSwatchParameter(source,key)&&!newBalanceStyleParameter(source,key)) source.searchParams.delete(key);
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
       url.hash&&url.hash!=="#"||/%(?:2f|5c|00|2e)/i.test(url.pathname)||conflictingRetailerSelectors(url)||invalidSelectedRetailer(url)||invalidReviewedRetailerSelection(url)||invalidStorefrontSelection(url)||invalidBelgianZalandoSelection(url)||invalidOpaqueModelSelection(url))return null;
    const keys=[...url.searchParams.keys()];
    const selectors=new Set<string>();
    for(const key of keys){
      if(/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)||navigationParameter(url,key)){
        url.searchParams.delete(key);continue;
      }
      const normalizedKey=key.toLowerCase();
      if(selectors.has(normalizedKey))return null;
      selectors.add(normalizedKey);
      const selectorValue=url.searchParams.get(key)??"";
      const recognizedSelector=/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|option_values|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key);
      const validSelectorValue=key.toLowerCase()==="option_values"
        ? /^(?:[1-9]\d{0,19})(?:,(?:[1-9]\d{0,19})){0,2}$/.test(selectorValue)
        : /^[a-z0-9._ -]{1,100}$/i.test(selectorValue);
      if((!recognizedSelector&&!zaraVariantParameter(url,key)&&!pumaSwatchParameter(url,key)&&!newBalanceStyleParameter(url,key))||
         url.searchParams.getAll(key).length!==1||!validSelectorValue)return null;
    }
    url.hash="";
    return url.href;
  }catch{return null;}
}

