import {uniqloPhotoSelection,matchesUniqloPhotoSelection} from "./uniqlo-photo.ts";
import {e5ArticleRoute} from "./storefront-selection.ts";
import {e5PublishedPhoto,e5PhotoResponse,isE5NestedMediaPath,isE5PublishedMediaPath} from "./e5-photo.ts";
// Pure product parsing and URL policy. Never execute scripts from retailer pages.
import { retailers as shops } from "./retailers.ts";
import { isProductVariantParameter, productLinkRelation, selectStructuredProduct, jbcProductCode, jbcSelectedArticle, hasMeaningfulProductVariant, olympArticlePath, eternaArticle, seidenstickerProductPath, bossProductPath, zaraVariantParameter } from "./product-evidence.ts";
import { classifyPhoto } from "./image-view.ts";
import {imageFilename,imageIdentity,imageResolution,rejectedImageSizing,explicitFullSizeRendition,invalidImageSizing} from "./image-rendition.ts";
import { MIN_PHOTO_SHORT_SIDE, MIN_PHOTO_LONG_SIDE } from "./image-quality.ts";
import {observedArticlePhotoRoute,observedArticleRelation,observedArticlePhoto,eligibleArticlePhoto,isZalandoPublishedMedia,zalandoPublishedPhoto,mangoPublishedPhoto,isNewBalancePublishedMedia,newBalancePublishedPhoto,adidasPhotoAsset} from "./observed-article-photo.ts";
import {zalandoCategoryHint} from "./zalando-category.ts";
import {extraMediaRetailer,extraPublishedAsset,extraPublishedLabel,coherentOnlyPhotoAnchors} from "./extra-article-photo.ts";
import {catalogueMediaRetailer,cataloguePhoto} from "./catalogue-photo.ts";

// Amplience is a shared CDN: accept only the observed Carhartt WIP tenant,
 // article/colour/view identifier and sizing/format parameters.
function carharttPhotoAsset(url:URL):{base:string;kind:string;view:string}|null{
  if(url.hostname!=="cdn.media.amplience.net")return null;
  const m=url.pathname.match(/^\/i\/carhartt_wip\/(I\d{6}_[A-Z0-9]{2,4}_[A-Z0-9]{2,4})-(ST|OF)-(\d{2})$/i);
  if(!m)return null;
  const kind=m[2].toUpperCase(),seen=new Set<string>();
  for(const [key,value] of url.searchParams){
    if(seen.has(key))return null;
    seen.add(key);
    if(key==="$"+kind+"$"&&value==="")continue;
    if(key==="fmt"&&value==="auto")continue;
    if(key==="qlt"&&value==="default")continue;
    if((key==="w"||key==="h")&&/^[1-9]\d{0,4}$/.test(value))continue;
    return null;
  }
  return {base:m[1],kind,view:m[3]};
}
// SELECTED's public PDP publishes the exact colour-specific image identity
// on an image-only Salesforce DIS route of checkout.selected.com.
// Do not allow arbitrary checkout paths or guess numbered gallery views.
function selectedCdnAsset(url:URL):{key:string;view:string}|null{
  if(url.hostname!=="checkout.selected.com"||url.protocol!=="https:"||url.port||url.username||url.password||url.hash)return null;
  const match=url.pathname.match(/^\/dw\/image\/v2\/BDTC_PRD\/on\/demandware\.static\/-\/Sites-pim-catalog\/default\/dw[a-f0-9]{8}\/pim-static\/SL\/(\d{8})\/(\d{8}_[a-z0-9]{1,60}_\d{6,8})_(\d{3})\.jpg$/i);
  if(!match||!match[2].startsWith(match[1]+"_"))return null;
  for(const [name,value] of url.searchParams){
    if(url.searchParams.getAll(name).length!==1)return null;
    if(name==="sm"&&value==="fit")continue;
    if(name==="strip"&&value==="false")continue;
    if((name==="sw"||name==="sh")&&/^[1-9]\d{0,3}$/.test(value))continue;
    return null;
  }
  return {key:match[2].toLowerCase(),view:match[3]};
}
function selectedProductKey(page:URL):string|null{
  if(!["www.selected.com","selected.com"].includes(page.hostname)||hasMeaningfulProductVariant(page))return null;
  return page.pathname.match(/^\/[a-z]{2}-[a-z]{2}\/p\/[a-z0-9-]{1,200}\/(\d{8}_[a-z0-9]{1,60}_\d{6,8})\/?$/i)?.[1]?.toLowerCase()??null;
}
function selectedPhotoAsset(url:URL,page:URL):boolean{
  const key=selectedProductKey(page);
  return !!key&&selectedCdnAsset(url)?.key===key;
}
function legacyBestsellerPdp(page:URL):boolean{
  return /^\/[a-z]{2}-[a-z]{2}\/[a-z0-9-]{1,220}-(?:\d{8}_[a-z0-9]{1,60}(?:_\d{6,8})?|\d{13})\.html$/i.test(page.pathname);
}
function scopedRetailerImage(url:URL,retailer:string):boolean{
  const extra=extraMediaRetailer(url);
  if(extra)return retailer===extra&&!!extraPublishedAsset(url);
  if(url.hostname==="assets.adidas.com"&&url.pathname.startsWith("/images/"))return retailer==="adidas"&&!!adidasPhotoAsset(url);
  if(url.hostname==="media.mango.com")return retailer==="mango"&&!!mangoPublishedPhoto(url);
  if(isZalandoPublishedMedia(url))return retailer==="zalando"&&!!zalandoPublishedPhoto(url);
  if(isNewBalancePublishedMedia(url))return retailer==="newbalance"&&!!newBalancePublishedPhoto(url);
  if(url.hostname==="checkout.selected.com")return retailer==="selected"&&!!selectedCdnAsset(url);
  if(url.hostname==="cdn.media.amplience.net")return retailer==="carharttwip"&&!!carharttPhotoAsset(url);
  if(url.hostname==="assets.digitalcontent.marksandspencer.app")
    return retailer==="marksandspencer"&&!url.search&&/^\/images\/w_\d{2,5}(?:%2c|,)q_auto(?:%2c|,)f_auto\/SD_\d{2}_T\d{2}_\d{4}_[a-z0-9_]+\/[a-z0-9-]+$/i.test(url.pathname);
  return true;
}

// Exact observed JBC ImageKit SEO route. The suffix is not the asset name.
// Recover only the same colour-specific original. Never request the
// retailer's di-404.jpg fallback: it could be a valid large non-product image.
function jbcPhotoAsset(url:URL,page:URL):URL|null{
  const article=jbcSelectedArticle(page);
  if(!article||url.hostname!=="media.jbc.be"||url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash||/%(?:2f|5c|00|2e)/i.test(url.pathname))return null;
  const direct=url.pathname.match(/^\/jbc\/products\/images\/(\d{6}[a-z]{3}_\d{1,3}_[ls](?:_model)?)\.jpg$/i);
  const wrapped=url.pathname.match(/^\/ik-seo\/jbc\/products\/images\/(\d{6}[a-z]{3}_\d{1,3}_[ls](?:_model)?)\/([^/]+)\/[^/]+\.jpg$/i);
  const asset=direct?.[1]??wrapped?.[1];
  if(!asset||!asset.toUpperCase().startsWith(article+"_"))return null;
  if(wrapped){
    let transform:string;
    try{transform=decodeURIComponent(wrapped[2]);}catch{return null;}
    if(!/^tr:(?:di-@@jbc@@products@@images@@404\.jpg,)?w-[1-9]\d{0,4}$/i.test(transform))return null;
  }
  return new URL("/jbc/products/images/"+asset+".jpg",url.origin);
}
function asosProductId(page:URL):string|null{
  return ["www.asos.com","asos.com"].includes(page.hostname)?page.pathname.match(/\/prd\/(\d{6,12})\/?$/i)?.[1]??null:null;
}
// ASOS publishes extensionless image IDs under /products/<slug>/<id>-<view>.
// Only observed sizing/preset parameters may be removed; the exact published
// ID, view and suffix remain unchanged. No numeric view is called a packshot.
function asosPhotoAsset(url:URL,page:URL):URL|null{
  const article=asosProductId(page);
  if(!article||hasMeaningfulProductVariant(page)||url.hostname!=="images.asos-media.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const asset=url.pathname.match(/^\/products\/[a-z0-9-]{1,250}\/(\d{6,12})-\d{1,2}(?:-[a-z0-9-]{1,80})?$/i);
  if(asset?.[1]!==article)return null;
  const seen=new Set<string>();
  for(const [key,value] of url.searchParams){
    if(seen.has(key))return null;
    seen.add(key);
    if(key==="fit"&&value==="constrain")continue;
    if(key==="wid"&&/^[1-9]\d{0,4}$/.test(value))continue;
    if(/^\$n_\d{2,4}w\$/.test(key)&&value==="")continue;
    return null;
  }
  return new URL(url.pathname,url.origin);
}

export function retailerUrl(value: string, retailer?: string, image = false): { url: URL; retailer: string } | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    // A malformed e5 nested URL is metadata, never a request target.
    if(isE5NestedMediaPath(url))return null;
    // These newly scoped same-origin and CDN media paths are never PDPs.
    const catalogueMedia=catalogueMediaRetailer(url);
    if(catalogueMedia&&(!image||retailer&&retailer!==catalogueMedia||!cataloguePhoto(url)))return null;
    const shop = Object.entries(shops).find(([name, entry]) =>
      (!retailer || name === retailer) && (!catalogueMedia||name===catalogueMedia) &&
      (entry.pages.includes(url.hostname) || (image && entry.images.includes(url.hostname) && scopedRetailerImage(url,name))),
    );
    if (!shop) return null;
    url.hash = "";
    return { url, retailer: shop[0] };
  } catch { return null; }
}

type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue | undefined => value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : undefined;
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
const clean = (value: unknown, limit = 300): string => typeof value === "string" ? decode(value).replace(/\s+/g, " ").trim().slice(0, limit) : "";
function decode(value: string) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|nbsp|#39|#x27|#\d{1,7}|#x[\da-f]{1,6});/gi, (entity) => {
    const named: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&#39;": "'", "&#x27;": "'" };
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const n = entity[2]?.toLowerCase() === "x" ? parseInt(entity.slice(3, -1), 16) : parseInt(entity.slice(2, -1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
  });
}
function attributes(tag: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const match of tag.matchAll(/([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/gi)) {
    values[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return values;
}
function hasType(entry: RecordValue, type: string) {
  return list(entry["@type"]).some((value) => typeof value === "string" && value.split(/[/#:]/).pop() === type);
}
function products(value: unknown): RecordValue[] {
  const result: RecordValue[] = [];
  const queue = [...list(value)];
  let count = 0;
  while (queue.length && count++ < 250) {
    const next = queue.shift();
    if (Array.isArray(next)) { queue.push(...next.slice(0, 100)); continue; }
    const node = record(next);
    if (!node) continue;
    if (hasType(node, "Product") || hasType(node, "ProductGroup")) result.push(node);
    // Do not mix in related/recommended items or arbitrary variants.
    for (const key of ["@graph", "mainEntity", "mainEntityOfPage"]) if (node[key]) queue.push(node[key]);
  }
  return result;
}
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matches(text: string, expression: string) {
  return new RegExp("(?:^|[^\\p{L}\\p{N}])(?:" + expression + ")(?=$|[^\\p{L}\\p{N}])", "iu").test(text);
}
const colourNames: [string, string][] = [
  ["navy(?: blue)?|marine(?:blauw|blau)?|bleu marine|donkerblauw(?:e)?|dunkelblau|midnight blue|blu navy|blu notte|azul marino", "#172D50"],
  ["light blue|sky blue|polar blue|lichtblauw(?:e)?|hemelsblauw(?:e)?|hellblau|bleu clair|bleu ciel|celeste|azzurro chiaro|azul claro", "#A9C9E9"],
  ["petroleumblauw|eendenblauw|petrol(?: blue)?|bleu petrole|petrolblau", "#285E6B"],
  ["mid blue|medium blue|middenblauw|mittelblau", "#608DBF"],
  ["dark green|donkergroen(?:e)?|dunkelgrun|vert fonce|forest green|verde scuro|verde oscuro", "#244A36"],
  ["olive(?: green)?|olijf(?:groen)?|oliv(?:grun)?|vert olive|khaki|kaki|verde oliva", "#687348"],
  ["light brown|lichtbruin(?:e)?|hellbraun|marron clair", "#AD8664"],
  ["dark brown|donkerbruin(?:e)?|dunkelbraun|marron fonce", "#4D372A"],
  ["ochre|oker|ocker|ocre", "#C19A35"],
  ["light grey|light gray|lichtgrijs(?:e)?|lichtgrijze|hellgrau|gris clair", "#C7C9CC"],
  ["storm cloud", "#34465B"],
  ["dark grey|dark gray|charcoal|donkergrijs(?:e)?|donkergrijze|dunkelgrau|gris fonce|anthracite|antraciet", "#45474D"],
  ["off[- ]white|ecru|ivory|ivoor|el fenbein|elfenbein|cream|creme|broken white|gebroken wit|panna|avorio|marfil|eggnog", "#F2EBDD"],
  ["burgundy|bordeaux|wine red|wijnrood|weinrot", "#762C41"],
  ["light pink|lichtroze|hellrosa|rose clair|frosted rose", "#F1C5D1"],
  ["beige|sand|zand|sable|tan", "#C8B394"],
  ["camel|cognac|cammello", "#B17A48"],
  ["white|wit(?:te)?|weiss|blanc(?:he)?s?|bianc[oa]|blanc[oa]", "#FFFFFF"],
  ["black|zwart(?:e)?|schwarz|noir(?:e)?s?|ner[oa]|negr[oa]", "#171717"],
  ["grey|gray|grijs|grijze|grau|gris|grigi[oa]", "#8B8D91"],
  ["blue|blauw(?:e)?|blau|bleu(?:e)?s?|blu|azzurr[oa]|azul", "#416A9B"],
  ["green|groen(?:e)?|grun|vert(?:e)?s?|verde", "#477653"],
  ["brown|bruin(?:e)?|braun|marron|brun|marrone|moro|tabacco", "#79573E"],
  ["red|rood|rode|rot|rouge|ross[oa]|roj[oa]", "#B43A3C"],
  ["pink|roze|rosa|rose", "#DB87A8"],
  ["purple|paars|violett|violet|lila", "#805C99"],
  ["yellow|geel|gele|gelb|jaune|giall[oa]|amarill[oa]", "#E1BC53"],
  ["orange|oranje|arancio|naranja", "#D77A3C"],
];

export function inferColors(value: string): string[] {
  let text = normalize(value);
  const hits: { index: number; color: string }[] = [];
  for (const match of text.matchAll(/#[a-f0-9]{6}\b/gi)) hits.push({ index: match.index ?? 0, color: match[0].toUpperCase() });
  for (const [expression, color] of colourNames) {
    const re = new RegExp("(^|[^\\p{L}\\p{N}])(" + expression + ")(?=$|[^\\p{L}\\p{N}])", "giu");
    text = text.replace(re, (full: string, prefix: string, name: string, index: number) => {
      hits.push({ index: index + prefix.length, color });
      return prefix + " ".repeat(name.length);
    });
  }
  return [...new Set(hits.sort((a, b) => a.index - b.index).map((hit) => hit.color))].slice(0, 6);
}

// Prefer an explicit colour suffix such as "Pink Serial T-shirt - White"
// over a collection name that happens to contain another colour word.
export function inferTitleColors(value: string): string[] {
  const suffixes = value.split(/\s+(?:[-–—]|\|)\s+/).slice(1).reverse();
  for (const suffix of suffixes) {
    const parts = normalize(suffix).split(/\s*(?:\/|,|&|\+|\b(?:and|en|et|und|e|y)\b)\s*/i).filter(Boolean);
    if (parts.length && parts.every(part => /^#[a-f0-9]{6}$/i.test(part.trim()) ||
        colourNames.some(([pattern]) => new RegExp("^(?:" + pattern + ")$", "iu").test(part.trim())))) {
      const colors = inferColors(suffix);
      if (colors.length) return colors;
    }
  }
  return inferColors(value);
}

export function inferPattern(value: string) {
  const text = normalize(value);
  if (matches(text, "houndstooth|pied[- ]de[- ]poule|pepita|hahnentritt")) return "houndstooth";
  if (matches(text, "herringbone|visgraat|chevrons?|fischgrat")) return "herringbone";
  if (matches(text, "paisley|cachemire print")) return "paisley";
  if (matches(text, "strip(?:e[sd]?|ing)|pinstripes?|strepen(?:print)?|streepdessin|a righe|a rayas|streeppatroon|gestreept(?:e)?|ray(?:e|ee|es|ees|ures?)|streifen|gestreift(?:e[rsn]?)?")) return "striped";
  if (matches(text, "check(?:ed|s)?|plaid|tartan|gingham|windowpane|a quadri|a cuadros|ruitpatroon|ruit(?:en|jes)?|geruit(?:e)?|carreaux|vichy|kariert(?:e[rsn]?)?|karo")) return "checked";
  if (matches(text, "polka[ -]dots?|dotted|stippen|gestipt|pois|gepunktet")) return "dotted";
  if (matches(text, "floral|flower(?:ed|s)?|bloemen|fleuri(?:e)?|blumen")) return "floral";
  if (matches(text, "graphic|printed|print|stampa|estampad[oa]|motif|bedrukt|imprime|bedruckt")) return "printed";
  if (matches(text, "solid(?: colou?r)?|plain|tinta unita|liso|effen|uni(?:e)?|einfarbig")) return "solid";
  return undefined;
}

export function inferCategory(value: string) {
  const text = normalize(value);
  const rules: [string, string][] = [
    ["polo(?: shirt)?s?|poloshirts?|polohemd(?:en)?", "Polo shirts"],
    ["t[- ]?shirts?|tee(?: shirt)?s?|tshirts?|camisetas?|magliett[ae]", "T-shirts"],
    ["sweaters?|sweatshirts?|hoodies?|pullovers?|jumpers?|cardigans?|knitwear|knitted[- ]tops?|rollneck|turtleneck|(?:baby|kinder)?trui(?:en)?|vest(?:en)?|pulls?|strick|strickjacke|gilets?|maglion[ei]|maglia|maglieria|felp[ae]|sudaderas?|jerseys?", "Sweaters"],
    ["trousers?|pants|chinos?|jeans|shorts|broek(?:en)?|pantalons?|pantaloni|pantalones|hose[n]?|bermudas?", "Trousers"],
    ["blazers?|jackets?|coats?|overcoats?|parkas?|jas(?:sen)?|mantels?|vestes?|manteaux?|jacken?|sakko|surchemises?|overshirts?|giacch[ae]|giubbott[oi]|cappott[oi]|chaquetas?|abrigos?", "Outerwear"],
    ["sneakers?|shoes?|loafers?|boots?|trainers?|schoenen|chaussures|schuhe|stiefel|scarpe|mocassini|zapatos|zapatillas|sandal(?:en|s)?", "Shoes"],
    ["socks?|sokken|chaussettes|socken|calzini|calcetines|ties?|scarves|scarf|belts?|hats?|caps?|bags?|accessories|stropdas|sjaal|riem|cravate|echarpe|ceinture|gurtel|cravatt[ae]|cintur[ae]|borse|cinturon", "Accessories"],
    ["shirts?|hemd(?:en)?|overhemd(?:en)?|jeanshemd(?:en)?|chemises?|hemdbluse|blouses?|camici[ae]|camisas?", "Shirts"],
  ];
  return rules.find(([expression]) => matches(text, expression))?.[1];
}

// Refine a broad retailer colour only within the same colour family, and never
// override a selected variant or an explicitly specific colour.
function refineColors(explicit: string[], title: string[], retailer?: string): string[] {
  if (retailer !== "brooklyn" || explicit.length !== 1 || title.length !== 1) return explicit;
  const families: Record<string, string[]> = {
    "#416A9B": ["#A9C9E9","#172D50","#285E6B","#608DBF"],
    "#79573E": ["#AD8664","#4D372A"],
    "#8B8D91": ["#C7C9CC","#45474D"],
    "#477653": ["#244A36","#687348"],
  };
  return families[explicit[0]]?.includes(title[0]) ? title : explicit;
}
function isNonClothing(name: string, category?: string): boolean {
  return !category && matches(normalize(name), "gift[- ]?cards?|gift vouchers?|cadeaubon(?:nen)?|cadeaukaart(?:en)?|geschenkgutschein(?:e)?|gutscheinkarte|carte cadeau|buono regalo|cupcakes?|chocolates?|chocolade|chocolat|parfum|perfume|eau de toilette|eau de parfum");
}

// Conservative fallback for specific, known product-detail URL shapes.
// Never infer that a general category page is a product from its title alone.
// GANT publishes its article and colour in both the PDP and PhotoStudio
// filename. The Salesforce cache hash, upload timestamp and season may
// differ for distinct views. Compare the numeric colour (5 == 005), not
// a neighbouring article or a different colour. Never invent asset URLs.
function gantProductKey(page:URL):string|null{
  if(!retailerUrl(page.href,"gant"))return null;
  const match=page.pathname.match(/^\/(?:[a-z]{2}-[a-z]{2}\/)?p\/[a-z0-9-]{1,200}\/(\d{7})-(\d{1,3})\/?$/i);
  return match?match[1]+"-"+match[2].padStart(3,"0"):null;
}
function gantPhotoAsset(url:URL,page:URL):"flat"|"model"|"detail"|null{
  const key=gantProductKey(page);
  if(!key||!retailerUrl(url.href,"gant",true)||url.hash)return null;
  const match=url.pathname.match(/^\/dw\/image\/v2\/BFLN_PRD\/on\/demandware\.static\/-\/Sites-gant-master\/default\/dw[a-f0-9]{8}\/PhotoStudio\/time__\d{10}__\d{6}-(\d{7}-\d{3})-(flat|model|detail)-fv-\d{1,2}\.jpg$/i);
  if(!match||match[1]!==key)return null;
  for(const [name,value] of url.searchParams){
    if(!["sw","sh","width","height","w","h"].includes(name)||url.searchParams.getAll(name).length!==1||!/^[1-9]\d{0,3}$/.test(value))return null;
  }
  return match[2].toLowerCase() as "flat"|"model"|"detail";
}
function gantStudioPath(url:URL):boolean{
  return /\/PhotoStudio\//i.test(url.pathname);
}

function productDetailPath(page: URL): boolean {
  const shop = retailerUrl(page.href)?.retailer;
  const path = page.pathname;
  if(observedArticlePhotoRoute(page)?.article)return true;
  if (shop === "olymp") return !!olympArticlePath(page);
  if (shop === "eterna") return !!eternaArticle(page);
  if (shop === "seidensticker") return seidenstickerProductPath(page);
  if (shop === "boss") return bossProductPath(page);
  if (shop === "gant") return !!gantProductKey(page)||/^\/[a-z]{2}-[a-z]{2}\/p\/[a-z0-9-]{3,180}\/\d{6,10}-\d{2,5}\/?$/i.test(path);
  if (shop === "superdry") return /^\/[a-z]{2}-[a-z]{2}\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]{3,180}-\d{5,9}\.html$/i.test(path);
  if (shop === "lesdeux") return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?products\/[a-z0-9][a-z0-9-]{1,180}\/?$/i.test(path);
  if (shop === "as") return !!asosProductId(page);
  if (shop === "jbc") return !!jbcProductCode(page);
  if (shop === "cks") return /-\d{6}[a-z]{3}\.html$/i.test(path);
  if (shop === "veritas") return /-\d{6}[a-z0-9]{6}-[a-z0-9]{3}\/?$/i.test(path);
  if (shop === "ca") return /^\/[a-z]{2}\/[a-z]{2}\/shop\/[a-z0-9-]+-\d{7}\/\d{1,3}\/?$/i.test(path);
  if (shop === "asadventure") return /^\/[a-z]{2}\/p\/[a-z0-9-]+-[a-z]\d{2}[a-z]{3}\d{4}\.html$/i.test(path);
  if (shop === "asics") return !!asicsProductKey(page);
  if (shop === "tyrwhitt") return /\/[a-z]{3}\d{4}[a-z0-9]{3}\.html$/i.test(path);
  if (shop === "massimo") return /-l\d{7,10}\/?$/i.test(path);
  if (shop === "zara") return /-p\d{6,10}\.html$/i.test(path);
  if (shop === "hm") return /\/productpage\.\d+\.html$/i.test(path);
  if (shop === "uniqlo") return /\/products\/E\d{5,}/i.test(path);
  if (shop === "suitsupply") return /\/[a-z]\d{3,8}[a-z0-9]*\.html$/i.test(path);
  if (shop === "boggi") return /-BO\d{2}[A-Z]\d{4}(?:[A-Z0-9]+)?\.html$/i.test(path);
  if (shop === "selected" && selectedProductKey(page)) return true;
  if ((shop === "vila" || shop === "pieces") && legacyBestsellerPdp(page)) return true;
  if (shop === "jackjones" || shop === "selected" || ["only","veromoda","nameit","pieces","vila"].includes(shop ?? "")) return /\/product\/\d{7,10}(?:_[a-z0-9_]+)?\/[a-z0-9-]+\/?$/i.test(path);
  if (shop === "brooklyn") return /-\d{8,12}-\d{2,8}\/?$/i.test(path);
  if (shop === "e5") return /-\d{6,9}\/?$/i.test(path);
  if (shop === "carharttwip") return /\/(?:[a-z]{2}-[a-z]{2}\/)?p\/[a-z0-9-]+-\d+\/?$/i.test(path);
  if (shop === "marksandspencer") return /\/p\/clp\d{7,10}\/?$/i.test(path);
  if (shop === "pmelegend") return /-[a-z]{3}\d{6,9}-\d{3,6}\/?$/i.test(path);
  if (shop === "zalando") return /-[a-z0-9]{9}-[a-z0-9]{3}\.html$/i.test(path);
  return !!shop && !!shopifyProductEndpoint(page, shop);
}

// Compare the image's filename, not the surrounding product/CDN directory.
// A path containing "product" must never make a collar/detail photo rank higher.
type ImageHints = Map<string, string[]>;
function candidateIdentity(value: string, page: URL): string | null {
  try {
    const retailer = retailerUrl(page.href)?.retailer;
    if (!retailer || !value || value.length > 2048) return null;
    const raw=new URL(value,page);
    const uniqloSelection=uniqloPhotoSelection(page);
    if(uniqloSelection&&!matchesUniqloPhotoSelection(raw,uniqloSelection))return null;
    const candidate=retailer==="e5"&&(isE5NestedMediaPath(raw)||e5ArticleRoute(page)&&isE5PublishedMediaPath(raw))?e5PublishedPhoto(raw,page):raw;
    if(!candidate)return null;
    const allowed = retailerUrl(candidate.href, retailer, true);
    if(!allowed||invalidImageSizing(allowed.url))return null;
    const strict=observedArticlePhotoRoute(page);
    if(strict)return observedArticlePhoto(allowed.url,strict)?.key??null;
    return (retailer==="jbc"?jbcPhotoAsset(allowed.url,page)?.href:
      retailer==="as"?asosPhotoAsset(allowed.url,page)?.href:
      retailer==="brooklyn"?brooklynPhotoSource(allowed.url,page)?.href:
      retailer==="pmelegend"?pmePhotoAsset(allowed.url,page)?.key:
      retailer==="lesdeux"?lesDeuxShopifySource(allowed.url)?.href:undefined) ?? imageIdentity(allowed.url);
  } catch { return null; }
}
const photoUrlFields = ["contentUrl","src","url","imageUrl","image_url","originalSrc","original_src"] as const;
const photoLabelFields = ["alt","altText","alt_text","imageAlt","image_alt","caption","imageCaption","image_caption","view","viewType","view_type","imageView","image_view","imageType","image_type","shotType","shot_type","photoType","photo_type","viewAngle","view_angle","angle","presentation","role","imageRole","image_role"] as const;
function imageValue(value: unknown): string {
  const entry = record(value);
  if (!entry) return clean(value, 2048);
  return photoUrlFields.map(key => clean(entry[key], 2048)).find(Boolean) ?? "";
}
// An explicit view field has stronger semantics than the word "front" in
// a garment name ("front pocket", for example). Preserve that distinction.
function photoViewLabel(value:unknown):string{
  const text=clean(value,160);
  const direction=normalize(text).replace(/[_-]+/g," ").trim();
  if(/^(?:front|front view|frontal|frontal view|face|voorkant|voorzijde|vooraanzicht|vorderansicht|fronte|vista frontal|vista frontale|vue de face|face avant)$/.test(direction))return "front view";
  if(/^(?:back|rear|back view|rear view|achterkant|achteraanzicht|ruckansicht|dos|vue de dos|vista trasera|vista posteriore)$/.test(direction))return "back view";
  if(/^(?:side|side view|profile|side profile|zijkant|zijaanzicht|seitenansicht|vue de cote|vista laterale)$/.test(direction))return "side view";
  return text;
}
const explicitViewFields = new Set(["view","viewType","view_type","imageView","image_view","viewAngle","view_angle","angle"]);
function explicitPhotoFlags(entry: RecordValue): string[] {
  // False, missing, or arbitrary values are not proof of a model-free photo.
  const onBody=["isOnModel","is_on_model","isModelImage","is_model_image","isMannequinVisible","is_mannequin_visible"].some(key=>entry[key]===true);
  const standalone=["isPackshot","is_packshot","isFlatLay","is_flat_lay"].some(key=>entry[key]===true);
  return [onBody?"on model":"",standalone?"product only":""].filter(Boolean);
}
function imageDescription(value: unknown, includeGeneral = true): string {
  const entry = record(value);
  if (!entry) return "";
  return [...explicitPhotoFlags(entry),...photoLabelFields.map(key => explicitViewFields.has(key)?photoViewLabel(entry[key]):entry[key]), ...(includeGeneral ? [entry.name, entry.description, entry.alternateName] : [])]
    .map(part => clean(part, 160)).filter(Boolean).join(" ").slice(0, 400);
}
const galleryDataAttributes = ["data-images","data-gallery","data-image-gallery","data-media","data-product-gallery","data-product-media"] as const;
const galleryImageAttributes = ["src","data-src","data-lazy-src","data-original","data-zoom-image","data-large-image","data-hires","data-full-image","data-full-src","data-zoom-src","data-image","data-image-url","data-image-src","data-original-src","data-zoom-url","data-image-large","data-image-full","data-src-large","data-lazy","data-lazyload","data-full","data-large","data-hi-res"] as const;
// Read the URL token before its descriptors. Commas inside a published
// URL (for example auto=compress,format) are not candidate separators.
// This follows the URL-token boundary in the HTML srcset algorithm.
function srcsetUrls(value:string):string[]{
  const urls:string[]=[];
  let i=0;
  while(i<value.length&&urls.length<100){
    while(i<value.length&&/[\s,]/.test(value[i]))i++;
    const start=i;
    while(i<value.length&&!/\s/.test(value[i]))i++;
    const token=value.slice(start,i);
    if(!token)break;
    const url=token.replace(/,+$/,"");
    if(url&&url.length<=2048)urls.push(url);
    if(token.endsWith(","))continue;
    while(i<value.length&&value[i]!==",")i++;
    if(i<value.length)i++;
  }
  return urls;
}
function imageTagDescription(tag:string,attr:Record<string,string>):string{
  const isImage=/^<img\b/i.test(tag);
  const flags=explicitPhotoFlags({
    isOnModel:attr["data-is-on-model"]==="true",
    isModelImage:attr["data-is-model-image"]==="true",
    isMannequinVisible:attr["data-mannequin-visible"]==="true"||attr["data-is-mannequin-visible"]==="true",
    isPackshot:attr["data-is-packshot"]==="true",
    isFlatLay:attr["data-is-flat-lay"]==="true"
  });
  return [...flags,isImage?attr.alt:undefined,isImage?attr.title:undefined,attr["data-alt"],attr["data-image-alt"],
    photoViewLabel(attr["data-view"]),photoViewLabel(attr["data-view-type"]),photoViewLabel(attr["data-image-view"]),photoViewLabel(attr["data-view-angle"]),
    attr["data-image-type"],attr["data-image-role"],attr["data-image-caption"],attr["data-alt-text"],attr["data-shot-type"],attr["data-photo-type"],attr["data-presentation"]]
    .map(value=>clean(value,120)).filter(Boolean).join(" ").slice(0,400);
}
// Descriptions enrich already accepted URLs, never introduce other products.
// Do not use page titles, product descriptions, nearby images or gallery order
// as evidence of whether a particular photo includes a model.
function collectImageHints(page: URL, candidates: string[], objects: unknown[] = [], html = ""): ImageHints {
  const accepted = new Set(candidates.map(value => candidateIdentity(value, page)).filter((key): key is string => key !== null));
  const hints: ImageHints = new Map();
  if (!accepted.size) return hints;
  function add(value: string, hint: string) {
    if (!hint) return;
    const key = candidateIdentity(value, page);
    if (!key || !accepted.has(key)) return;
    const descriptions = hints.get(key) ?? [];
    if (descriptions.length < 8 && !descriptions.includes(hint)) {
      descriptions.push(hint.slice(0, 400));
      hints.set(key, descriptions);
    }
  }
  for (const object of objects) add(imageValue(object), imageDescription(object));
  let lastOgImage = "";
  // Parse bounded retailer HTML, with no script execution.
  for (const match of html.matchAll(/<(?:img|source|a|button|div|meta)\b[^>]*>/gi)) {
    const attr = attributes(match[0]);
    if (/^<meta\b/i.test(match[0])) {
      const key = (attr.property ?? attr.name ?? "").toLowerCase();
      if (["og:image", "og:image:secure_url", "og:image:url"].includes(key)) lastOgImage = attr.content ?? "";
      else if (key === "og:image:alt") add(lastOgImage, clean(attr.content, 400));
      continue;
    }
    const description=imageTagDescription(match[0],attr);
    if (!description) continue;
    for (const key of [...galleryImageAttributes,"href"]) add(attr[key] ?? "", description);
    for (const key of ["srcset","data-srcset"]) for (const value of srcsetUrls(attr[key]??"")) add(value,description);
  }
  // Many galleries attach photo-specific labels to opaque URLs in inert
  // JSON, rather than to HTML img attributes. Enrich ONLY already accepted
  // image identities. This pass cannot add a product, colour or image URL.
  // Never apply one caption to a record with multiple distinct assets.
  if (html) {
    let budget = 12000;
    let matched = 0;
    function visit(value: unknown, depth = 0) {
      if (--budget < 0 || depth > 12 || matched >= 200) return;
      if (Array.isArray(value)) {
        for (const item of value) { if (budget <= 0 || matched >= 200) break; visit(item, depth + 1); }
        return;
      }
      const entry = record(value);
      if (!entry) return;
      const mediaType = clean(entry.media_type ?? entry.mediaType ?? entry.type, 50).toLowerCase();
      // Video and 3D preview frames are not garment photography evidence.
      if ((mediaType && /^(?:video|external_video|model_3d|3d|model|animation)$/.test(mediaType)) ||
          hasType(entry,"VideoObject")) return;
      const imageRecord = hasType(entry,"ImageObject") || /^(?:image|photo|picture)$/.test(mediaType);
      const isProduct = hasType(entry,"Product") || hasType(entry,"ProductGroup") || /^(?:product|variant|collection)$/.test(mediaType);
      const hint = isProduct ? "" : imageDescription(entry, imageRecord);
      if (hint) {
        const direct = [...photoUrlFields,"large","zoom","full","original"]
          .map(key => clean(entry[key],2048)).filter(Boolean);
        if (imageRecord && record(entry.preview_image)) {
          const preview = imageValue(entry.preview_image);
          if (preview) direct.push(preview);
        }
        const keys = new Set(direct.map(value => candidateIdentity(value,page)));
        if (direct.length && keys.size === 1 && accepted.has([...keys][0] ?? "")) {
          add(direct[0],hint);
          matched++;
        }
      }
      for (const item of Object.values(entry)) {
        if (budget <= 0 || matched >= 200) break;
        if (item && typeof item === "object") visit(item,depth+1);
      }
    }
    function json(raw: string) {
      if (budget <= 0 || matched >= 200 || raw.length > 500000) return;
      visit(parseLinkedData(raw));
    }
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      if (budget <= 0 || matched >= 200) break;
      const type = attributes(match[1]).type?.split(";")[0].trim().toLowerCase();
      if (type === "application/json" || type === "application/ld+json") json(match[2]);
    }
    for (const match of html.matchAll(/<(?:div|button|a|img|source|section)\b[^>]*>/gi)) {
      if (budget <= 0 || matched >= 200) break;
      const attr = attributes(match[0]);
      for (const key of galleryDataAttributes) if (attr[key]) json(attr[key]);
    }
  }
  return hints;
}

// Reverse only the documented Charles Tyrwhitt Salesforce DIS wrapper for
// the same observed static source path. No new filename, host, SKU or
// content-selecting query parameters are guessed. Prefer the actual original;
// other ranked product views remain candidates if the source cannot be fetched.
function tyrwhittOriginal(url: URL): URL | null {
  const match=url.pathname.match(/^\/dw\/image\/v2\/[a-z0-9_]+(\/on\/demandware\.static\/-\/Sites-ctshirts-master\/default\/[a-z0-9/_-]+\.(?:jpe?g|png|webp))$/i);
  if(!match||![...url.searchParams.keys()].every(key=>["sw","sh","w","h","width","height","q","sm","sfrm"].includes(key)))return null;
  // DIS may change output format. Do not guess the source extension.
  const sourceFormat=url.searchParams.get("sfrm");
  if(sourceFormat&&!match[1].toLowerCase().endsWith("."+sourceFormat.toLowerCase()))return null;
  return new URL(match[1],url.origin);
}
// UNIQLO publishes the exact goods_<colour>_<article> asset with a width
// rendition. Remove only that numeric width parameter, never change the
// article, colour, aspect ratio or filename. The real downloaded dimensions
// still have to pass the normal gate; this cannot manufacture larger pixels.
function uniqloOriginal(url:URL,article:string|undefined,colour:string|undefined):URL|null{
  if(!article||!colour||url.hostname!=="image.uniqlo.com"||
     !url.pathname.includes("/imagesgoods/"+article+"/")||
     !new RegExp("^(?:[a-z]{2})?goods_"+colour+"_"+article+"(?:_3x4)?\\.(?:jpe?g|png|webp)$","i").test(imageFilename(url)))return null;
  const keys=[...url.searchParams.keys()];
  if(keys.length!==1||keys[0]!=="width"||!/^\d{1,5}$/.test(url.searchParams.get("width")??"")||url.searchParams.getAll("width").length!==1)return null;
  const original=new URL(url.href);original.searchParams.delete("width");return original;
}
// Shopify's public product API publishes original CDN assets with a version
// parameter. Recover only the very same observed file when its sole extra
// transformation is a numeric width OR height. Never remove a crop, format,
// signature, variant selector or another unknown query parameter.
// Les Deux publishes a small centre-cropped Shopify image. Recover only the
// identical tenant, filename and version, never a different colour or view.
function lesDeuxShopifySource(url:URL):URL|null{
  if(url.hostname!=="cdn.shopify.com"||url.protocol!=="https:"||url.port||url.username||url.password||url.hash||
    !/^\/s\/files\/1\/2987\/0758\/files\/\d{6,12}_\d{5,10}_\d{2,5}-[a-z0-9-]{1,80}_[a-z0-9_-]{1,40}\.(?:webp|jpe?g|png)$/i.test(url.pathname))return null;
  const keys=[...url.searchParams.keys()];
  if(keys.some(key=>!["v","width","height","crop"].includes(key)||url.searchParams.getAll(key).length!==1))return null;
  if(!/^\d{1,16}$/.test(url.searchParams.get("v")??""))return null;
  for(const key of ["width","height"])if(url.searchParams.has(key)&&(!/^\d{1,4}$/.test(url.searchParams.get(key)??"")||Number(url.searchParams.get(key))<1||Number(url.searchParams.get(key))>5760))return null;
  if(url.searchParams.has("crop")&&(url.searchParams.get("crop")!=="center"||!url.searchParams.has("width")||!url.searchParams.has("height")))return null;
  const original=new URL(url.href);
  for(const key of ["width","height","crop"])original.searchParams.delete(key);
  return original;
}
function shopifyPhotoSource(url:URL,retailer:string):URL|null{
  if(retailer==="lesdeux"){
    const original=lesDeuxShopifySource(url);
    if(original&&retailerUrl(original.href,retailer,true))return original;
  }
  const path=url.hostname==="cdn.shopify.com"
    ? /^\/s\/files\/(?:\d+\/){3,4}(?:files|products)\/[^/]+\.(?:jpe?g|png|webp)$/i.test(url.pathname)
    : (shops[retailer]?.shopify||retailer==="scotchsoda")&&shops[retailer]?.pages.includes(url.hostname)&&/^\/cdn\/shop\/(?:files|products)\/[^/]+\.(?:jpe?g|png|webp)$/i.test(url.pathname);
  if(!path||!retailerUrl(url.href,retailer,true)||url.hash||/%(?:2f|5c|00|2e)/i.test(url.pathname))return null;
  const keys=[...url.searchParams.keys()];
  if(keys.some(key=>!["v","width","height"].includes(key)||url.searchParams.getAll(key).length!==1))return null;
  if(url.searchParams.has("v")&&!/^\d{1,16}$/.test(url.searchParams.get("v")??""))return null;
  const sizing=keys.filter(key=>key!=="v");
  if(sizing.length>1||sizing.some(key=>!/^\d{1,5}$/.test(url.searchParams.get(key)??"")||Number(url.searchParams.get(key))<1))return null;
  const original=new URL(url.href);
  for(const key of sizing)original.searchParams.delete(key);
  return original;
}

// Bel&Bo's observed Magento catalogue thumbnail lives in the documented
// generated image-cache directory. Recover only the same original upload
// path and filename on the retailer's own public host.
function belboOriginal(url:URL):URL|null{
  if(!["www.bel-bo.be","bel-bo.be"].includes(url.hostname)||url.search)return null;
  const match=url.pathname.match(/^\/media\/catalog\/product\/cache\/[a-f0-9]{32}\/([a-z0-9_]\/[a-z0-9_]\/[a-z0-9_.-]+\.(?:jpe?g|png|webp))$/i);
  if(!match)return null;
  return new URL("/media/catalog/product/"+match[1],url.origin);
}
// Brooklyn's published Amplify CDN URLs contain the exact Magento original
// URL as an encoded path segment. Never alter a signature or forward an
// arbitrary nested URL. A product-specific ID in both the PDP and the
// source filename is required before recovering a direct source.
function brooklynArticle(page:URL):string|undefined{
  return retailerUrl(page.href)?.retailer==="brooklyn"&&productDetailPath(page)
    ?page.pathname.match(/-(\d{2,8})\/?$/)?.[1]:undefined;
}
function brooklynPhotoSource(url:URL,page:URL):URL|null{
  const id=brooklynArticle(page);
  if(!id)return null;
  let source=url;
  if(url.hostname==="brooklyn.cdn.amplifydigital.be"){
    try{
      const keys=[...url.searchParams.keys()];
      if(keys.some(key=>!["auto","fit","w","h","ixlib","s"].includes(key)||url.searchParams.getAll(key).length!==1))return null;
      if(url.searchParams.get("fit")!=="clip"||url.searchParams.get("auto")!=="compress,format"||
         !/^[a-f0-9]{32}$/i.test(url.searchParams.get("s")??"")||
         !/^php-\d+\.\d+\.\d+$/.test(url.searchParams.get("ixlib")??"")||
         !["w","h"].every(key=>/^\d{1,5}$/.test(url.searchParams.get(key)??"")))return null;
      source=new URL(decodeURIComponent(url.pathname.slice(1)));
    }catch{return null;}
  }
  if(!["www.brooklyn.be","brooklyn.be"].includes(source.hostname)||!retailerUrl(source.href,"brooklyn",true)||source.search||source.hash)return null;
  const match=source.pathname.match(/^\/media\/catalog\/product\/([a-z0-9_])\/([a-z0-9_])\/(\d{2,8})_\d{4}_[a-f0-9]{4,16}\.(?:jpe?g|png|webp)$/i);
  return match&&match[3]===id&&match[1]===id[0]&&match[2]===id[1]?source:null;
}
function brooklynProxyPath(url:URL):boolean{
  // Reject malformed or nested external proxy destinations, including a
  // double-encoded URL, rather than asking a third-party CDN to resolve them.
  return url.hostname==="brooklyn.cdn.amplifydigital.be"&&
    (/^\/https?(?:%25|%3a|:)/i.test(url.pathname)||/^\/%68/i.test(url.pathname));
}

// Shopware publishes separate /media/ originals and /thumbnail/ renditions.
// Only accept an actual published rendition with the exact original path
// and article-colour/view identity, not an invented thumbnail URL.
function pmeProxyPath(url:URL):boolean{
  return url.hostname==="webcdn.justbrands.nl"&&/^\/imgproxy\//i.test(url.pathname);
}
function pmePhotoAsset(url:URL,page:URL):{key:string;rendition:boolean;resolution:number}|null{
  if(retailerUrl(page.href)?.retailer!=="pmelegend"||!productDetailPath(page)||
    !retailerUrl(url.href,"pmelegend",true)||url.search)return null;
  const sku=page.pathname.match(/-([a-z]{3}\d{6,9}-\d{3,6})\/?$/i)?.[1];
  if(!sku)return null;
  let source=url,proxyWidth:number|undefined;
  if(pmeProxyPath(url)){
    // Exact literal public route observed in #353. Only a width operation
    // followed by the official retailer media URL is supported. Reject
    // arbitrary nested hosts, crops, extra operations and content selectors.
    const wrapped=url.pathname.match(/^\/imgproxy\/_\/w:(\d{3,4})\/plain\/(https:\/\/(?:www\.)?pme-legend\.com\/media\/\d{10}\/catalog\/product\/upload\/[a-z0-9_-]+\.(?:jpe?g|png|webp))$/i);
    if(!wrapped)return null;
    proxyWidth=Number(wrapped[1]);
    if(proxyWidth<MIN_PHOTO_SHORT_SIDE)return null;
    try{source=new URL(wrapped[2]);}catch{return null;}
    if(!retailerUrl(source.href,"pmelegend",true)||source.search||source.hash)return null;
  }
  const match=source.pathname.match(/^\/(media|thumbnail)\/(\d{10})\/catalog\/product\/upload\/([a-z]{3}\d{6,9}-\d{3,6})_(\d{1,2})(?:_(\d{3,5})x(\d{3,5}))?\.(?:jpe?g|png|webp)$/i);
  if(!match||match[3].toLowerCase()!==sku.toLowerCase())return null;
  const thumbnail=match[1].toLowerCase()==="thumbnail";
  if(thumbnail!==!!match[5]||proxyWidth!==undefined&&thumbnail)return null;
  const rendition=thumbnail||proxyWidth!==undefined;
  const resolution=proxyWidth??(thumbnail?Math.max(Number(match[5]),Number(match[6])):Number.MAX_SAFE_INTEGER);
  if(thumbnail&&(Math.min(Number(match[5]),Number(match[6]))<MIN_PHOTO_SHORT_SIDE||resolution<MIN_PHOTO_LONG_SIDE))return null;
  return {key:source.origin+"/media/"+match[2]+"/catalog/product/upload/"+match[3].toLowerCase()+"_"+match[4],rendition,resolution};
}

export function explicitThumbnail(url:URL):boolean{
  // A full-size but explicitly blurred or very low-quality rendition is not
  // a replacement for a real product photograph. q is meaningful only on DIS.
  for(const key of ["blur","blurry","sblur","lqip"]){
    if(url.searchParams.getAll(key).some(value=>!/^(?:0|false|off)$/i.test(value)))return true;
  }
  const qualityKeys=/^\/dw\/image\/v2\//i.test(url.pathname)?["q","quality","qlt"]:["quality","qlt"];
  for(const key of qualityKeys){
    if(url.searchParams.getAll(key).some(value=>/^\d{1,3}$/.test(value)&&Number(value)<35))return true;
  }
  return rejectedImageSizing(url);
}
function originalStatic(url:URL):boolean{
  return /^\/on\/demandware\.static\/-\/Sites-ctshirts-master\/default\//i.test(url.pathname)&&!url.search;
}

function exactSku(page: URL): string | undefined {
  const retailer = retailerUrl(page.href)?.retailer;
  return (retailer === "tyrwhitt" || retailer === "suitsupply") && productDetailPath(page)
    ? page.pathname.match(/\/([a-z][a-z0-9]{3,15})\.html$/i)?.[1]?.toLowerCase() : undefined;
}
function skuMatchesImage(url: URL, sku: string): boolean {
  const name = imageFilename(url);
  return name === sku || name.startsWith(sku + "_") || name.startsWith(sku + "-") || name.startsWith(sku + ".");
}

// Check the actual final asset after redirects, not only the requested URL.
// Publicly observed Scotch & Soda studio (S) versus on-body (R) views.
// Match the exact article/colour in both the PDP handle and the published
// filename. These codes are not evidence on other stores or other variants.
function scotchGalleryKey(page:URL):string|null{
  if(!retailerUrl(page.href,"scotchsoda")||
    !/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?products\/[a-z0-9][a-z0-9-]{0,180}\/?$/i.test(page.pathname)||
    [...page.searchParams.keys()].some(isProductVariantParameter))return null;
  const matches=[...page.pathname.matchAll(/-(\d{6})-([a-z0-9]{2,6})(?=-|\/?$)/gi)];
  return matches.length===1?(matches[0][1]+"_"+matches[0][2]).toLowerCase():null;
}
function numericRenditionParams(url:URL):boolean{
  return [...url.searchParams.entries()].every(([key,value])=>
    ["v","width","height","w","h"].includes(key)&&/^\d{1,16}$/.test(value)&&url.searchParams.getAll(key).length===1);
}
function scotchPhotoLabel(url:URL,page:URL):string{
  const key=scotchGalleryKey(page);
  if(!key||!retailerUrl(url.href,"scotchsoda",true)||!numericRenditionParams(url)||
    !(url.hostname==="cdn.shopify.com"?/^\/s\/files\/\d+\/\d+\/\d+\/\d+\/files\//i.test(url.pathname):/^\/cdn\/shop\/files\//i.test(url.pathname)))return "";
  const match=imageFilename(url).match(/^(\d{6}_[a-z0-9]{2,6})_([rs])_(\d{2})_(fnt|bck|dtl)(?:_c)?(?:_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})?\.(?:png|jpe?g|webp)$/i);
  if(!match||match[1]!==key)return "";
  if(match[4]==="dtl")return "detail photo";
  return (match[2]==="s"?"product only ":"on model ")+(match[4]==="fnt"?"front view":"back view");
}
// Exact asset annotations from human-reviewed public contact sheets, not a
// global numeric-suffix rule. Restrict them to the audited product and CDN
// path; other articles remain unknown until their evidence is established.
// A contradictory photo-specific model label still wins in classifyPhoto.
function auditedPhotoLabel(url:URL,page:URL):string{
  if(!numericRenditionParams(url))return "";
  const retailer=retailerUrl(page.href)?.retailer;
  const path=page.pathname.replace(/\/$/,"");
  const file=imageFilename(url);
  if(retailer==="noexcess"&&path.endsWith("/products/sedoc-travel-shirt-dark-brown")&&
    url.hostname==="cdn.shopify.com"&&url.pathname.startsWith("/s/files/1/0572/3914/2572/files/")){
    const view=file.match(/^33410885sn_042_([1-7])\.jpg$/)?.[1];
    if(view==="5")return "product only front view";
    if(view==="6")return "product only back view";
    if(view==="7")return "detail photo";
    if(view==="2")return "on model back view";
    if(view)return "on model front view";
  }
  if(retailer==="zeb"&&path.endsWith("/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop")&&
    url.hostname==="cdn.shopify.com"&&url.pathname.startsWith("/s/files/1/0862/1332/9239/files/")){
    const view=file.match(/^12289361_navy_20blazer_20aop(?:_([2-5]))?\.jpg$/);
    if(view){
      if(view[1]==="5")return "product only front view";
      if(view[1]==="2"||view[1]==="3")return "detail photo";
      return view[1]==="4"?"on model side view":"on model front view";
    }
  }
  if(retailer==="brooklyn"&&brooklynArticle(page)==="1264"&&
    file==="1264_0009_ec27.jpg"&&brooklynPhotoSource(url,page))return "brand logo";
  return "";
}
// ASICS product URLs encode the exact article AND colour. Its published
// Scene7 gallery assets use an underscore between the two codes. Never
// derive or guess a new asset name; select only URLs observed in the page.
function asicsProductKey(page:URL):string|null{
  if(!retailerUrl(page.href,"asics")||[...page.searchParams.keys()].some(isProductVariantParameter))return null;
  const match=page.pathname.match(/^\/[a-z]{2}\/[a-z]{2}-[a-z]{2}\/([a-z0-9][a-z0-9-]{1,160})\/p\/([0-9]{4}[a-z][0-9]{3})-([0-9]{3})\.html$/i);
  return match?(match[2]+"_"+match[3]).toLowerCase():null;
}
function asicsPhotoAsset(url:URL,page:URL):boolean{
  const key=asicsProductKey(page);
  if(!key||url.hostname!=="images.asics.com"||url.protocol!=="https:"||url.port||url.username||url.password||url.hash)return false;
  const asset=url.pathname.match(/^\/is\/image\/asics\/([0-9]{4}[a-z][0-9]{3}_[0-9]{3})_([a-z0-9_]{2,45})$/i);
  if(!asset||asset[1].toLowerCase()!==key)return false;
  const view=asset[2].toLowerCase();
  if(/(?:^|_)(?:swatch|thumb|thumbnail|logo|detail|model|lifestyle)(?:_|$)/.test(view))return false;
  // Limit Scene7 commands to published product presets and ordinary sizing.
  // Never send composite/layer/remote-resource commands supplied by HTML.
  for(const [name,value] of url.searchParams){
    if(url.searchParams.getAll(name).length!==1)return false;
    if(/^\$(?:sfcc-product(?:-zoom|-large)?|product(?:-zoom|-large)?)\$/i.test(name)&&value==="")continue;
    if(/^(?:wid|hei)$/.test(name)&&/^[1-9][0-9]{0,3}$/.test(value)&&Number(value)<=2400)continue;
    if(name==="scl"&&value==="1")continue;
    if(name==="fmt"&&/^(?:jpeg|jpg|png|webp)$/i.test(value))continue;
    if(name==="qlt"&&/^(?:[4-9][0-9]|100)$/.test(value))continue;
    return false;
  }
  return ![...url.searchParams.keys()].some(name=>/swatch|thumb/i.test(name));
}
function asicsOriginal(url:URL,page:URL):URL|null{
  if(!asicsPhotoAsset(url,page))return null;
  // Adobe Image Serving scl=1 returns the original asset without scaling.
  // Same observed asset, no change of article/colour/view. Avoid upscaling.
  const source=new URL(url.origin+url.pathname);
  source.searchParams.set("scl","1");
  source.searchParams.set("fmt","jpg");
  return source;
}
function asicsGallery(html:string,page:URL):string[]{
  if(!asicsProductKey(page))return [];
  const found=new Set<string>();
  for(const raw of galleryImageValues(html)){
    try{const u=new URL(raw,page);if(asicsPhotoAsset(u,page))found.add(u.href);}catch{/* invalid */}
    if(found.size>=60)break;
  }
  return [...found];
}
function asicsPhotoLabel(url:URL,page:URL):string{
  if(!asicsPhotoAsset(url,page))return "";
  return /_SL_LT_GLB$/i.test(url.pathname)?"product only side view":"";
}
function asicsProductFallback(html:string,page:URL,meta:Map<string,string>){
  if(!asicsProductKey(page))return null;
  // Accept only an explicitly identified product page. A generic homepage,
  // challenge page, unrelated recommendation or colour chip cannot qualify.
  const canonical=[...html.matchAll(/<link\b[^>]*>/gi)].map(m=>attributes(m[0])).filter(a=>a.rel?.toLowerCase()==="canonical").map(a=>a.href);
  const links=[meta.get("og:url"),...canonical].filter(Boolean);
  if(!links.length||links.some(value=>productLinkRelation([value],page)!=="exact"))return null;
  const title=clean(meta.get("og:title")??html.match(/<title\b[^>]*>([\s\S]{1,400}?)<\/title>/i)?.[1]);
  const category=inferCategory(title);
  const gallery=asicsGallery(html,page);
  if(!title||!category||!gallery.length)return null;
  const parts=title.split("|").map(part=>part.trim());
  const name=parts[0];
  const colorText=parts.find(part=>part.includes("/")&&inferColors(part).length)??"";
  return {name,brand:"ASICS",category,colorText,images:gallery};
}

function auditedMassimoAsset(url:URL,page:URL):"front"|"model"|null{
  if(!retailerUrl(page.href,"massimo")||page.pathname!=="/be/overhemd-regular-fit-popeline-100-katoen-l01906256"||
    page.searchParams.get("pelement")!=="67504306"||page.searchParams.getAll("pelement").length!==1||
    [...page.searchParams.keys()].some(key=>key!=="pelement")||url.hostname!=="static.massimodutti.net"||
    url.protocol!=="https:"||url.port||url.username||url.password||url.hash)return null;
  const match=url.pathname.match(/^\/assets\/public\/[a-f0-9]{4}\/[a-f0-9]{4}\/[a-f0-9]{12}\/[a-f0-9]{12}\/(01906256250-o(1|6|7))\/\1\.jpg$/i);
  if(!match)return null;
  for(const [key,value] of url.searchParams){
    if(url.searchParams.getAll(key).length!==1)return null;
    if(key==="f"&&value==="auto")continue;
    if(key==="ts"&&/^\d{13}$/.test(value))continue;
    if(key==="w"&&/^[1-9]\d{0,3}$/.test(value))continue;
    return null;
  }
  return match[2]==="1"?"front":"model";
}

function retailerPhotoLabel(url:URL,page:URL):string{
  const strict=observedArticlePhotoRoute(page);
  if(strict&&observedArticlePhoto(url,strict)?.packshot)return "packshot";
  const extra=extraPublishedAsset(url);
  if(extra&&strict?.retailer===extra.retailer&&observedArticlePhoto(url,strict)){const label=extraPublishedLabel(extra,page);if(label)return label;}
  const massimo=auditedMassimoAsset(url,page);
  if(massimo==="front")return "product only front view";
  if(massimo==="model")return "on model";
  const gant=gantPhotoAsset(url,page);
  if(gant==="flat")return "product only front view";
  if(gant==="model")return "on model front view";
  if(gant==="detail")return "detail photo";
  const asset=retailerUrl(page.href)?.retailer==="carharttwip"?carharttPhotoAsset(url):null;
  if(asset?.kind==="OF")return "on model";
  if(asset?.kind==="ST"&&asset.view==="01")return "product only front view";
  if(asset?.kind==="ST"&&asset.view==="02")return "product only back view";
  return asicsPhotoLabel(url,page)||scotchPhotoLabel(url,page)||auditedPhotoLabel(url,page);
}
export function scotchPhotoGalleryEndpoint(page:URL):URL|null{
  return scotchGalleryKey(page)?new URL(page.pathname.replace(/\/$/,"")+".js",page.origin):null;
}
export function isScotchStudioPhoto(value:string,page:URL):boolean{
  try{return scotchPhotoLabel(new URL(value,page),page).startsWith("product only");}catch{return false;}
}
export function needsScotchPhotoGallery(imageUrls:readonly string[],page:URL):boolean{
  // Require an exact previously accepted, colour-specific on-body image.
  // Never use the extra endpoint to recover an unproven or blocked product.
  return !!scotchGalleryKey(page)&&!imageUrls.some(value=>isScotchStudioPhoto(value,page))&&imageUrls.some(value=>{
    try{return scotchPhotoLabel(new URL(value,page),page).startsWith("on model");}catch{return false;}
  });
}
export function isProductPhotoResponse(url:URL,page:URL,requested:URL):boolean{
  const uniqloSelection=uniqloPhotoSelection(page);
  if(uniqloSelection&&(!matchesUniqloPhotoSelection(requested,uniqloSelection)||!matchesUniqloPhotoSelection(url,uniqloSelection)))return false;
  if(explicitThumbnail(url))return false;
  const strict=observedArticlePhotoRoute(page);
  if(strict){
    const expected=observedArticlePhoto(requested,strict),actual=observedArticlePhoto(url,strict);
    return !!expected&&!!actual&&eligibleArticlePhoto(actual)&&actual.key===expected.key;
  }
  const retailer=retailerUrl(page.href)?.retailer;
  if(retailer==="e5"&&(isE5NestedMediaPath(url)||isE5NestedMediaPath(requested)||e5ArticleRoute(page)&&(isE5PublishedMediaPath(url)||isE5PublishedMediaPath(requested))))return e5PhotoResponse(url,page,requested);
  if(retailer==="gant"&&gantProductKey(page)&&(gantStudioPath(url)||gantStudioPath(requested))){
    const kind=gantPhotoAsset(url,page);
    return !!kind&&kind!=="detail"&&kind===gantPhotoAsset(requested,page)&&imageIdentity(url)===imageIdentity(requested);
  }
  if(url.hostname==="checkout.selected.com"||requested.hostname==="checkout.selected.com"){
    return retailer==="selected"&&selectedPhotoAsset(url,page)&&selectedPhotoAsset(requested,page)&&imageIdentity(url)===imageIdentity(requested);
  }
  if(retailer==="jbc"&&jbcProductCode(page)){
    const expected=jbcPhotoAsset(requested,page),actual=jbcPhotoAsset(url,page);
    // An SEO wrapper with a default image is not an acceptable final response.
    return !!expected&&!!actual&&expected.href===actual.href&&actual.href===url.href;
  }
  if(retailer==="as"&&asosProductId(page)){
    const expected=asosPhotoAsset(requested,page),actual=asosPhotoAsset(url,page);
    return !!expected&&!!actual&&expected.href===actual.href;
  }
  const shopifySource=retailer?shopifyPhotoSource(requested,retailer):null;
  if(shopifySource&&shopifyPhotoSource(url,retailer!)?.href!==shopifySource.href)return false;
  if(retailer==="asics"&&asicsProductKey(page))return asicsPhotoAsset(url,page)&&asicsPhotoAsset(requested,page)&&url.pathname===requested.pathname;
  const sku=retailer==="tyrwhitt"?exactSku(page):undefined;
  // An opaque redirect is not proof of the same article or colour. Require
  // the exact image identity (ignoring numeric size only), or one of the
  // existing retailer-specific, same-source transformations below.
  const canonicalAsset=(value:URL)=>{
    const source=retailer==="brooklyn"?brooklynPhotoSource(value,page):
      retailer==="pmelegend"?null:retailer==="tyrwhitt"?tyrwhittOriginal(value):
      retailer==="belbo"?belboOriginal(value):retailer?shopifyPhotoSource(value,retailer):null;
    if(retailer==="pmelegend")return pmePhotoAsset(value,page)?.key??imageIdentity(value);
    return imageIdentity(source??value);
  };
  if(url.href!==requested.href&&canonicalAsset(url)!==canonicalAsset(requested))return false;
  if(retailer==="brooklyn"){
    const expected=brooklynPhotoSource(requested,page),actual=brooklynPhotoSource(url,page);
    if((expected&&expected.href!==actual?.href)||(brooklynProxyPath(url)&&!actual))return false;
  }
  if(retailer==="pmelegend"){
    const expected=pmePhotoAsset(requested,page),actual=pmePhotoAsset(url,page);
    if((expected&&expected.key!==actual?.key)||(pmeProxyPath(url)&&!actual))return false;
  }
  // A redirect to a different file can invalidate the ranked photo's view
  // (or a caption proving a numbered filename is a garment, not a swatch).
  if(sku&&(!skuMatchesImage(url,sku)||imageFilename(url)!==imageFilename(requested)))return false;
  let filename=url.pathname.split("/").pop()??"";
  try{filename=decodeURIComponent(filename);}catch{/* keep original */}
  const finalLabel=retailerPhotoLabel(url,page);
  const requestedLabel=retailerPhotoLabel(requested,page);
  if(requestedLabel.startsWith("product only")&&(!finalLabel.startsWith("product only")||imageFilename(url)!==imageFilename(requested)))return false;
  const finalView=classifyPhoto(filename,sku,finalLabel?[finalLabel]:[]);
  let originalName=requested.pathname.split("/").pop()??"";
  try{originalName=decodeURIComponent(originalName);}catch{/* keep original */}
  const originalView=classifyPhoto(originalName,sku,requestedLabel?[requestedLabel]:[]);
  // Do not silently substitute a known on-body photo on redirect.
  return finalView.score>-100&&(!finalView.onBody||originalView.onBody||url.href===requested.href);
}

// Bellerose Flake Mountain (BM262304 T1509-715): the owner reported
// that the last image in its eight-image product gallery is the standalone
// garment. The indexed public product page independently confirms eight
// gallery entries, but the individual bytes/filenames were not retrievable.
// This is a narrow ordering preference, not visual classification. Require
// the exact article, a complete same-source gallery, and no variant ambiguity.
// Never give positional evidence precedence over explicit studio/model labels.
function belleroseReportedGalleryPreference(page:URL,title:string,ordered:readonly string[],primary:string):string|null {
  if(retailerUrl(page.href)?.retailer!=="bellerose" ||
    !/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?products\/men-sweatshirts-flake-mountain\/?$/i.test(page.pathname) ||
    hasMeaningfulProductVariant(page) ||
    !/^flake crewneck sweatshirt(?:\s*\(262\s*\/\s*m\s*\/\s*mountain\))?$/i.test(title.trim()) ||
    ordered.length!==8 || !primary)return null;
  try {
    const assets=ordered.map(value=>shopifyPhotoSource(new URL(value,page),"bellerose"));
    if(assets.some(asset=>!asset))return null;
    const valid=assets as URL[];
    const first=valid[0];
    const dir=first.origin+first.pathname.slice(0,first.pathname.lastIndexOf("/")+1);
    if(valid.some(asset=>asset.origin+asset.pathname.slice(0,asset.pathname.lastIndexOf("/")+1)!==dir) ||
      new Set(valid.map(asset=>asset.pathname)).size!==8 ||
      shopifyPhotoSource(new URL(primary,page),"bellerose")?.href!==first.href)return null;
    return candidateIdentity(ordered[7],page);
  }catch{return null;}
}

function rankProductImages(raw: string[], page: URL, hints: ImageHints = new Map(), preferredUnknown: string|null = null): string[] {
  const retailer = retailerUrl(page.href)?.retailer;
  if (!retailer) return [];
  const strict=observedArticlePhotoRoute(page);
  const sku = exactSku(page);
  const selectedUniqloPhoto=uniqloPhotoSelection(page);
  const uniqloId = retailer === "uniqlo" ? page.pathname.match(/\/products\/E(\d{5,})/i)?.[1] : undefined;
  const requestedCode = uniqloId ? page.searchParams.get("colorDisplayCode") : null;
  const uniqloCode = requestedCode && /^\d{2}$/.test(requestedCode) ? requestedCode : null;
  const candidates: { url: URL; score: number; colourProof: number; resolution: number; index: number }[] = [];
  // Also consider explicitly published larger versions of the same accepted
  // asset. Generic gallery tags do not establish another product identity.
  for (const [index, value] of raw.entries()) {
    if (!value) continue;
    try {
      const rawUrl = new URL(value, page);
      if(selectedUniqloPhoto&&!matchesUniqloPhotoSelection(rawUrl,selectedUniqloPhoto))continue;
      const url=retailer==="e5"&&(isE5NestedMediaPath(rawUrl)||e5ArticleRoute(page)&&isE5PublishedMediaPath(rawUrl))?e5PublishedPhoto(rawUrl,page):rawUrl;
      if(!url)continue;
      const allowed = retailerUrl(url.href, retailer, true);
      if (!allowed || invalidImageSizing(allowed.url)) continue;
      const articleAsset=strict?observedArticlePhoto(allowed.url,strict):null;
      if(strict&&(!articleAsset||!eligibleArticlePhoto(articleAsset)))continue;
      if(retailer==="gant"&&gantProductKey(page)&&gantStudioPath(allowed.url)&&!gantPhotoAsset(allowed.url,page))continue;
      if(allowed.url.hostname==="checkout.selected.com"&&!selectedPhotoAsset(allowed.url,page))continue;
      if (sku && !skuMatchesImage(allowed.url, sku)) continue;
      if(retailer==="asics"&&asicsProductKey(page)&&!asicsPhotoAsset(allowed.url,page))continue;
      // On UNIQLO's public image CDN, colour-specific "goods_XX" assets
      // must match the selected colour, rather than a default variant.
      const brooklynSource=retailer==="brooklyn"?brooklynPhotoSource(allowed.url,page):null;
      if(retailer==="brooklyn"&&brooklynProxyPath(allowed.url)&&!brooklynSource)continue;
      const pmeAsset=retailer==="pmelegend"?pmePhotoAsset(allowed.url,page):null;
      if(retailer==="pmelegend"&&pmeProxyPath(allowed.url)&&!pmeAsset)continue;
      const jbcSource=retailer==="jbc"?jbcPhotoAsset(allowed.url,page):null;
      const asosSource=retailer==="as"?asosPhotoAsset(allowed.url,page):null;
      if(retailer==="jbc"&&jbcProductCode(page)&&!jbcSource)continue;
      if(retailer==="as"&&asosProductId(page)&&!asosSource)continue;
      const actualAsset=jbcSource??asosSource??brooklynSource??allowed.url;
      const filename = imageFilename(actualAsset);
      const colour = retailer === "uniqlo" && allowed.url.hostname === "image.uniqlo.com"
        ? filename.match(/(?:^|[a-z])goods_(\d{2})(?=[_.-]|$)/i)?.[1] : undefined;
      const assetId = retailer === "uniqlo" ? allowed.url.pathname.match(/\/imagesgoods\/(\d{5,})\//i)?.[1] : undefined;
      if (uniqloId && assetId && uniqloId !== assetId) continue;
      if (uniqloCode && colour && colour !== uniqloCode) continue;
      // The product-specific CDN image "goods_CC_ID.jpg" is the primary
      // full garment view. Colour chips and gallery detail assets are not.
      const primaryUniqlo = retailer === "uniqlo" && !!colour && /goods_\d{2}_\d{5,}(?:_3x4)?\.(?:jpg|jpeg|png|webp)$/i.test(filename);
      // Keep variant proof ahead of all presentation preferences. A front
      // packshot from another colour is not a valid alternative.
      const filenameWithCase = actualAsset.pathname.split("/").pop() ?? filename;
      let decodedFilename = filenameWithCase;
      try { decodedFilename = decodeURIComponent(filenameWithCase); } catch { /* malformed escapes */ }
      const evidence=retailerPhotoLabel(allowed.url,page);
      const descriptions=[...(evidence?[evidence]:[]),...(hints.get(candidateIdentity(value,page)??"")??[])];
      // The exact colour token may itself contain a photo-role word, e.g.
      // ChocolateChip. Strip only the proved full article/colour/variant key,
      // never the suffix or a generic image filename.
      const photoSku=sku??(selectedPhotoAsset(allowed.url,page)?selectedProductKey(page)??undefined:undefined);
      const classified = classifyPhoto(decodedFilename, photoSku, descriptions, primaryUniqlo, retailer === "tyrwhitt" && !!sku);
      // A reported ordering preference may break ties for an otherwise
      // unclassified/front candidate; never promote on-body, rear, detail
      // or rejected images over explicitly documented standalone views.
      const score = preferredUnknown && candidateIdentity(value,page)===preferredUnknown &&
        !classified.onBody && (classified.score===120 || classified.score===130) ? 150 : classified.score;
      if (score <= -100) continue;
      const shopifySource=shopifyPhotoSource(allowed.url,retailer);
      const original=jbcSource??asosSource??shopifySource??(retailer==="tyrwhitt"&&sku?tyrwhittOriginal(allowed.url):
        retailer==="uniqlo"&&colour===uniqloCode?uniqloOriginal(allowed.url,uniqloId,colour):
        retailer==="belbo"?belboOriginal(allowed.url):
        retailer==="brooklyn"?brooklynSource:retailer==="asics"?asicsOriginal(allowed.url,page):null);
      const candidate=original&&retailerUrl(original.href,retailer,true)?original:allowed.url;
      if(explicitThumbnail(candidate))continue;
      candidates.push({url: candidate, score, colourProof: uniqloCode && colour === uniqloCode ? 1 : 0, resolution: (articleAsset?articleAsset.width??Number.MAX_SAFE_INTEGER:pmeAsset?.resolution)??(jbcSource||asosSource||shopifySource||originalStatic(candidate)||original&&(retailer==="uniqlo"||retailer==="belbo"||retailer==="brooklyn")?Number.MAX_SAFE_INTEGER:imageResolution(candidate)), index});
      // If the original is unavailable or too large, retain the exact
      // published Magento rendition as a fallback; the resolution gate
      // still rejects its 265x265 colour tile.
      if((shopifySource||retailer==="belbo"||retailer==="brooklyn"||retailer==="asics")&&original&&candidate.href!==allowed.url.href&&!explicitThumbnail(allowed.url)){
        candidates.push({url:allowed.url,score,colourProof:0,resolution:imageResolution(allowed.url),index:index+0.5});
      }
    } catch { /* Invalid image URL. */ }
  }
  // Prefer proven colour-specific photos to generic OG/model photos.
  const ranked = candidates.sort((a,b) => b.colourProof - a.colourProof || b.score - a.score || a.index - b.index);
  const unique = new Map<string, typeof ranked[number]>();
  // Keep one explicitly published, smaller but still potentially full-size
  // rendition of the exact same asset. The binary gate, not the URL's
  // dimensions, decides acceptance. Do not invent a URL or increase budgets.
  const renditions=new Map<string,typeof ranked>();
  const explicitSize=(url:URL)=>{const asset=strict?observedArticlePhoto(url,strict):null;return asset?asset.width!==null&&eligibleArticlePhoto(asset):explicitFullSizeRendition(url);};
  for (const entry of ranked) {
    // SKU galleries can publish the same file with several sizing URLs.
    const source=retailer==="brooklyn"?brooklynPhotoSource(entry.url,page):null;
    const pme=retailer==="pmelegend"?pmePhotoAsset(entry.url,page):null;
    const shopifySource=shopifyPhotoSource(entry.url,retailer);
    const key=(strict?observedArticlePhoto(entry.url,strict)?.key:null)??(shopifySource?shopifySource.href+(shopifySource.href===entry.url.href?"#original":"#rendition"):source?source.href+(entry.url.hostname==="brooklyn.cdn.amplifydigital.be"?"#rendition":"#original"):
      pme?pme.key+(pme.rendition?"#rendition:"+pme.resolution:"#original"):imageIdentity(entry.url, sku));
    if(!sku&&!pme&&!source&&explicitSize(entry.url)){
      const group=renditions.get(key)??[];
      if(!group.some(item=>item.url.href===entry.url.href))group.push(entry);
      renditions.set(key,group);
    }
    const previous = unique.get(key);
    if (!previous) unique.set(key, entry);
    else if (entry.colourProof === previous.colourProof && entry.score === previous.score && entry.resolution > previous.resolution) unique.set(key, entry);
  }
  let photos=[...unique].flatMap(([key,primary])=>{
    const alternate=(renditions.get(key)??[]).filter(entry=>entry.url.href!==primary.url.href&&
      entry.score===primary.score&&entry.colourProof===primary.colourProof&&entry.resolution<primary.resolution)
      .sort((a,b)=>b.resolution-a.resolution||a.index-b.index)[0];
    return alternate?[primary,alternate]:[primary];
  });
  if(retailer==="pmelegend"){
    // When the original is over the byte limit, try the largest published
    // high-resolution rendition(s) of that exact view before abandoning it.
    // Preserve all presentation ranking tiers and the three-attempt budget.
    const groups=new Map<string,typeof photos>();
    for(const entry of photos){
      const asset=pmePhotoAsset(entry.url,page);
      const key=asset?.key??entry.url.href;
      const groupKey=entry.score+":"+key;
      const group=groups.get(groupKey)??[];
      group.push(entry);groups.set(groupKey,group);
    }
    photos=[...groups.values()].flatMap(group=>group.sort((a,b)=>b.resolution-a.resolution));
  }
  if(retailer==="tyrwhitt"&&sku){
    // Several CDN transformations may reference the same photo. Try distinct
    // views before alternate renditions, within each presentation tier.
    // Unknown content selectors are retained as fallback, never conflated.
    const distinctFirst=(entries:typeof photos)=>{
      const seen=new Map<string,number>(),first:typeof photos=[],alternate:typeof photos=[];
      for(const entry of entries){
        const name=imageFilename(entry.url),priorIndex=seen.get(name);
        if(priorIndex===undefined){seen.set(name,first.length);first.push(entry);continue;}
        const prior=first[priorIndex];
        // Within one named studio view prefer its published original over
        // a cropped rendition, but keep both distinct content URLs.
        if(entry.score===prior.score&&originalStatic(entry.url)&&!originalStatic(prior.url)){
          first[priorIndex]=entry;alternate.push(prior);
        }else alternate.push(entry);
      }
      return [...first,...alternate];
    };
    return [...distinctFirst(photos.filter(entry=>entry.score>=100)),
      ...distinctFirst(photos.filter(entry=>entry.score<100))].slice(0,8).map(entry=>entry.url.href);
  }
  return photos.slice(0, 8).map(entry => entry.url.href);
}

// Some PDP galleries publish images in inert JSON or data attributes rather
// than img/srcset tags. Only exact-SKU, allowlisted image URLs can enter this
// additional path. Never execute scripts or invent a filename/colour.
function embeddedSkuGallery(html:string,page:URL,matches?: (url:URL)=>boolean):RecordValue[]{
  const sku=exactSku(page),retailer=retailerUrl(page.href)?.retailer;
  if((!sku&&!matches)||!retailer)return [];
  const matchesArticle=matches??((url:URL)=>!!sku&&skuMatchesImage(url,sku));
  const found:RecordValue[]=[];
  const observed=new Set<string>();
  let budget=12000;
  function accept(value:unknown,description=""){
    if(typeof value!=="string"||value.length>2048||found.length>=100||(!matches&&sku&&!value.toLowerCase().includes(sku)))return;
    try{
      const url=retailerUrl(new URL(value,page).href,retailer,true)?.url;
      if(url&&(/\.(?:jpe?g|png|webp)$/i.test(url.pathname)||carharttPhotoAsset(url)||asosPhotoAsset(url,page))&&matchesArticle(url)){
        const key=url.href+"\n"+description;
        if(!observed.has(key)){observed.add(key);found.push({url:url.href,description});}
      }
    }catch{/* malformed URL */}
  }
  function visit(value:unknown,depth=0){
    if(--budget<0||depth>12||found.length>=100)return;
    if(typeof value==="string"){accept(value);return;}
    if(Array.isArray(value)){for(const item of value){if(budget<=0)break;visit(item,depth+1);}return;}
    const entry=record(value);
    if(!entry)return;
    const mediaType=clean(entry.media_type??entry.mediaType??entry.type,50).toLowerCase();
    if(/^(?:video|external_video|model_3d|3d|model|animation)$/.test(mediaType)||hasType(entry,"VideoObject"))return;
    const direct=[...photoUrlFields,"large","zoom","full","original"].map(key=>clean(entry[key],2048)).filter(Boolean);
    const identities=new Set(direct.map(value=>candidateIdentity(value,page)));
    const isProduct=hasType(entry,"Product")||hasType(entry,"ProductGroup")||/^(?:product|variant|collection)$/.test(mediaType);
    // A gallery object with several distinct assets may not apply a shared
    // presentation label to all of them. Individual children can still
    // carry their own image-specific evidence.
    const hint=direct.length&&identities.size===1&&!identities.has(null)&&!isProduct
      ?imageDescription(entry):"";
    for(const [key,item] of Object.entries(entry)){
      if(budget<=0)break;
      // Only a URL field directly on an image object may inherit its caption.
      if((photoUrlFields as readonly string[]).includes(key)||["large","zoom","full","original"].includes(key)){
        if(typeof item==="string")accept(item,hint);
        else visit(item,depth+1);
      }
      else visit(item,depth+1);
    }
  }
  function json(value:string){
    if(value.length>500000||(!matches&&sku&&!value.toLowerCase().includes(sku)))return;
    try{visit(JSON.parse(value));}catch{/* inert JSON only */}
  }
  for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(budget<=0||found.length>=100)break;
    if(attributes(match[1]).type?.split(";")[0].trim().toLowerCase()==="application/json")json(match[2]);
  }
  for(const match of html.matchAll(/<(?:div|button|a|img|source)\b[^>]*>/gi)){
    if(budget<=0||found.length>=100)break;
    const attr=attributes(match[0]);
    for(const key of galleryDataAttributes){
      if(attr[key])json(attr[key]);
    }
    const hint=imageTagDescription(match[0],attr);
    for(const key of galleryImageAttributes){
      if(attr[key])accept(attr[key],hint);
    }
  }
  if(!matches&&retailer==="tyrwhitt"&&found.length<100){
    // Full quoted static asset URLs can also live in CSS, inline gallery
    // configuration or nonstandard data attributes. Read literal links only.
    // Decode the common serialized slash/ampersand escapes, never execute JS.
    const decoded=decode(html).replace(/\\u002f/gi,"/").replace(/\\u0026/gi,"&").replace(/\\\//g,"/");
    for(const match of decoded.matchAll(/["']((?:(?:https:)?\/\/[a-z0-9.-]+)?\/(?:dw\/image\/v2\/[a-z0-9_]+\/)?on\/demandware\.static\/-\/Sites-ctshirts-master\/default\/[^"'<>\\\s]{1,1900})["']/gi)){
      if(found.length>=100)break;
      accept(match[1]);
    }
  }
  return found;
}

function galleryImageValues(html: string): string[] {
  const values: string[] = [];
  for (const match of html.matchAll(/<(?:img|source|meta|link|a|button|div)\b[^>]*>/gi)) {
    const attr = attributes(match[0]);
    for (const key of [...galleryImageAttributes,"href","content"]) {
      if (attr[key]) values.push(attr[key]);
    }
    for (const key of ["srcset","data-srcset"]) {
      if(attr[key])values.push(...srcsetUrls(attr[key]));
    }
  }
  return values;
}

// Use a retailer-published product image to anchor other explicitly named
// views of that same article. Never remove colour or opaque numeric codes.
// Preserve the exact origin, directory and non-sizing query parameters.
function viewFamily(url:URL):{key:string;base:string;labelled:boolean}|null{
  const carhartt=carharttPhotoAsset(url);
  if(carhartt){
    const family=new URL(url.href);
    family.pathname="/i/carhartt_wip/"+carhartt.base;
    family.searchParams.delete("$"+carhartt.kind+"$");
    return {key:imageIdentity(family),base:carhartt.base,labelled:true};
  }
  let filename=url.pathname.split("/").pop()??"";
  try{filename=decodeURIComponent(filename);}catch{return null;}
  if(!/\.(?:jpe?g|png|webp)$/i.test(filename))return null;
  const stem=filename.replace(/\.[^.]+$/,"");
  const base=stem.replace(/(?:[-_](?:on[-_]?model|off[-_]?model|ghost[-_]?mannequin|flat[-_]?lay|flat[-_]?shot|half[-_]?body|upper[-_]?body|lower[-_]?body|full[-_]?body|body[-_]?shot|off[-_]?body|on[-_]?body|still[-_]?life|pack[-_]?shot|product[-_]?(?:only|shot)|full[-_]?view|model|mannequin|front|back|rear|side|folded|hanger|detail|swatch))+(?:[-_]\d{1,2})?$/i,"");
  if(base.length<8||!/\d{3,}/.test(base)||!/^[a-z0-9._-]+$/i.test(base))return null;
  const family=new URL(url.href);
  family.pathname=url.pathname.slice(0,url.pathname.lastIndexOf("/")+1)+encodeURIComponent(base);
  return {key:imageIdentity(family),base,labelled:base!==stem};
}

function sameArticleGallery(html:string,page:URL,anchors:string[],requiredSku?:string):RecordValue[]{
  const retailer=retailerUrl(page.href)?.retailer;
  if(!retailer)return [];
  const families=new Set<string>();
  const sku=requiredSku?.toLowerCase().replaceAll("_","-");
  const containsSku=(base:string)=>!sku||("-"+base.toLowerCase().replaceAll("_","-")+"-").includes("-"+sku+"-");
  for(const anchor of anchors.slice(0,100)){
    if(!anchor)continue;
    try{
      const url=retailerUrl(new URL(anchor,page).href,retailer,true)?.url;
      const family=url&&viewFamily(url);
      if(family&&containsSku(family.base))families.add(family.key);
    }catch{/* malformed URL */}
  }
  if(!families.size)return [];
  const matches=(url:URL)=>{
    const family=viewFamily(url);
    // A bare code could be a swatch; never introduce an unlabelled sibling.
    return !!family&&family.labelled&&families.has(family.key);
  };
  const found=embeddedSkuGallery(html,page,matches);
  const known=new Set(found.map(entry=>entry.url));
  for(const raw of galleryImageValues(html)){
    if(found.length>=150)break;
    try{
      const url=retailerUrl(new URL(raw,page).href,retailer,true)?.url;
      if(url&&matches(url)&&!known.has(url.href)){found.push({url:url.href});known.add(url.href);}
    }catch{/* malformed URL */}
  }
  return found;
}

// Some retailer pages publish the visible product title and SKU-specific image
// tags, but no usable OG product metadata. Only use this evidence when the
// product URL itself has a known SKU and the image path includes that exact SKU.
function skuProductFallback(html: string, page: URL) {
  const retailer = retailerUrl(page.href)?.retailer;
  const sku = retailer === "tyrwhitt" || retailer === "suitsupply"
    ? page.pathname.match(/\/([a-z][a-z0-9]{3,15})\.html$/i)?.[1] : undefined;
  if (!sku || !productDetailPath(page)) return null;
  const title = clean(html.match(/<title\b[^>]*>([\s\S]{1,400}?)<\/title>/i)?.[1], 300).split("|")[0].trim();
  if (!title || !inferCategory(title)) return null;
  const embedded=embeddedSkuGallery(html,page);
  const observed=[...galleryImageValues(html),...embedded.map(imageValue)];
  const images = rankProductImages(observed.filter(value => {
    try {
      const url = new URL(value, page);
      return /\.(?:jpe?g|png|webp)$/i.test(url.pathname);
    } catch { return false; }
  }), page, collectImageHints(page,observed,embedded,html));
  if (!images.length) return null;
  return { title, images, brand: retailer === "tyrwhitt" ? "Charles Tyrwhitt" : "Suitsupply" };
}

function parseLinkedData(raw: string): unknown {
  const text = raw.trim().replace(/^\uFEFF/, "").replace(/^<!--\s*|\s*-->$/g, "").trim();
  try { return JSON.parse(text); } catch { /* Some templates encode JSON entities. */ }
  if (/&(?:quot|#34|#x22);/i.test(text)) {
    try { return JSON.parse(decode(text)); } catch { /* Do not evaluate non-JSON data. */ }
  }
  return undefined;
}

// JSON-LD products may refer to local ImageObject nodes instead of
// repeating a photo URL inline. Resolve only explicit references in the
// selected product's image field. Never collect every image on a page or
// follow remote @id URLs. Duplicate graph definitions fail closed.
function localImageKey(value: unknown,page: URL): string | null {
  if(typeof value !== "string" || value.length > 2048) return null;
  try {
    const link = new URL(value,page);
    if (!link.hash || link.username || link.password ||
        link.origin !== page.origin || link.pathname !== page.pathname ||
        link.search !== page.search) return null;
    return link.hash;
  } catch { return null; }
}
function collectLinkedImages(value: unknown,page:URL,definitions:Map<string,RecordValue|null>) {
  const queue = [value];
  let budget = 250;
  while(queue.length && budget-- > 0) {
    const next = queue.shift();
    if(Array.isArray(next)) { queue.push(...next.slice(0,100)); continue; }
    const node = record(next);
    if(!node) continue;
    if(hasType(node,"ImageObject")) {
      const key = localImageKey(node["@id"],page);
      const src=imageValue(node);
      if(key) definitions.set(key,definitions.has(key)||!src||localImageKey(src,page) ? null : node);
    }
    // Only the explicit graph, not arbitrary related-product subtrees.
    if(node["@graph"]) queue.push(node["@graph"]);
  }
}
function resolveLinkedImage(value: unknown,page:URL,definitions:Map<string,RecordValue|null>):unknown {
  const entry=record(value);
  const direct=imageValue(value);
  // A local fragment is a graph reference, never a request to the PDP.
  const key=localImageKey(direct,page)??(!direct?localImageKey(entry?.["@id"],page):null);
  if(key)return definitions.get(key)??null;
  return value;
}

// UNIQLO exposes the selected colour in its public product URL. Recognise
// only colour codes observed on its own product pages; these are approximate
// colour families, not calibrated garment colours.
const uniqloColours: Record<string, string> = {
  "11": "pink", "17": "red", "55": "green", "63": "blue", "65": "blue",
};
function uniqloVariantColour(page: URL, html: string): string {
  if (retailerUrl(page.href)?.retailer !== "uniqlo" || !productDetailPath(page)) return "";
  const code = page.searchParams.get("colorDisplayCode");
  if (code && /^\d{2}$/.test(code)) {
    // Look for a visible colour label matching the selected variant.
    const plain = decode(html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    const match = plain.match(new RegExp("(?:Colou?r|Kleur|Couleur|Farbe)\\s*:?\\s*" + code + "\\s+([\\p{L} -]{1,28})", "iu"));
    if (match && inferColors(match[1]).length) return match[1];
    return uniqloColours[code] ?? "";
  }
  return "";
}

export function parseProduct(html: string, page: URL, options: { requireExplicitIdentity?: boolean } = {}) {
  const candidates: RecordValue[] = [];
  const linkedImages = new Map<string,RecordValue|null>();
  const meta = new Map<string, string>();
  const micro = new Map<string, string>();
  const microImages: string[] = [];
  const images: string[] = [];
  const productScopes = [...html.matchAll(/itemtype\s*=\s*["']https?:\/\/schema\.org\/Product["']/gi)].length;
  if (productScopes === 1) {
    for (const match of html.matchAll(/<(?:meta|link|img)\b[^>]*>/gi)) {
      const attr = attributes(match[0]);
      const value = attr.content ?? attr.href ?? attr.src;
      const key = attr.itemprop?.toLowerCase();
      if (!key || !value) continue;
      if (!micro.has(key)) micro.set(key, value);
      if (key === "image") microImages.push(value);
    }
  }
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attr = attributes(match[0]);
    const key = (attr.property ?? attr.name ?? "").toLowerCase();
    if (key && attr.content && !meta.has(key)) meta.set(key, attr.content);
    if (["og:image", "og:image:secure_url", "og:image:url"].includes(key)) images.push(attr.content ?? "");
  }
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attr = attributes(match[1]);
    if (attr.type?.split(";")[0].trim().toLowerCase() !== "application/ld+json" || match[2].length > 500_000) continue;
    const data = parseLinkedData(match[2]);
    candidates.push(...products(data));
    collectLinkedImages(data,page,linkedImages);
  }
  const shopId = retailerUrl(page.href)?.retailer;
  const strictArticle=observedArticlePhotoRoute(page);
  if(strictArticle&&!strictArticle.article)return null;
  const ignoreParameter = (key: string) => shopId === "tyrwhitt" && /^(?:sourceCode|pf|dwvar_[a-z0-9]+_(?:collarSize|cuffType|sleeveLength|variation-fit))$/i.test(key);
  const direct = candidates.filter(candidate => hasType(candidate, "Product"));
  const groups = candidates.filter(candidate => hasType(candidate, "ProductGroup"));
  const variantsOf = (candidate: RecordValue) => list(candidate.hasVariant).map(record)
    .filter((entry): entry is RecordValue => !!entry && hasType(entry, "Product"));
  const relation = (candidate: RecordValue) => {
    const links=[...list(candidate.url),...list(candidate.offers).flatMap(offer=>list(record(offer)?.url))];
    return strictArticle?observedArticleRelation(links,candidate.sku,page,strictArticle):productLinkRelation(links,page,ignoreParameter);
  };
  const selection = selectStructuredProduct(direct, groups, variantsOf, relation);
  const product = selection.product;
  const group = selection.group;
  // A strict route may use page-level metadata only if all explicit OG and
  // canonical declarations prove this exact article/selection. A matched
  // structured product remains usable when unrelated page metadata is dropped.
  const pageLinks:string[]=[];
  if(strictArticle){
    for(const match of html.matchAll(/<(?:meta|link)\b[^>]*>/gi)){
      const attr=attributes(match[0]);
      if((attr.property??attr.name??"").toLowerCase()==="og:url")pageLinks.push(attr.content??"");
      if(attr.rel?.toLowerCase().split(/\s+/).includes("canonical"))pageLinks.push(attr.href??"");
    }
  }
  const strictPageEvidence=!strictArticle||pageLinks.length>0&&pageLinks.every(link=>productLinkRelation([link],page)==="exact");
  if(strictArticle&&!strictPageEvidence&&selection.relation!=="exact")return null;
  if(strictArticle&&!strictPageEvidence)images.length=0;
  const skuFallback = skuProductFallback(html, page);
  const asicsFallback=shopId==="asics"?asicsProductFallback(html,page,meta):null;
  const ogTitle = strictPageEvidence?clean(meta.get("og:title"), 300):"";
  const ogProduct = strictPageEvidence&&(/^product(?:[.:][a-z]+)?$/i.test(meta.get("og:type") ?? "") || meta.has("product:price:amount") || meta.has("product:retailer_item_id"));
  const exactOgProduct = ogProduct && !!ogTitle && (strictArticle?strictPageEvidence:productLinkRelation([meta.get("og:url")], page, ignoreParameter) === "exact");
  // A list or an unrelated product is not proof of this page's garment.
  if (!product && candidates.length && !skuFallback && !exactOgProduct && !asicsFallback) return null;
  if(strictArticle&&(selection.ambiguous||!(product?selection.relation==="exact":!candidates.length&&exactOgProduct)))return null;
  const zaraVersion=zaraVariantParameter(page,"v1");
  if(zaraVersion&&(selection.ambiguous||!(product?selection.relation==="exact":!candidates.length&&exactOgProduct)))return null;
  const trustMicro = !strictArticle&&(candidates.length === 0 || !!product);
  const strictCanonicalFallback=!!strictArticle||["olymp","eterna","seidensticker","gant","superdry","lesdeux","stateofart","boss"].includes(shopId??"");
  const newlyRecognised=strictCanonicalFallback||["as","jbc","cks","veritas","ca","asadventure"].includes(shopId??"")||
    (shopId==="selected"&&!!selectedProductKey(page))||((shopId==="vila"||shopId==="pieces")&&legacyBestsellerPdp(page));
  const pathCategory=strictArticle?.retailer==="zalando"?zalandoCategoryHint(meta.get("product:category")??"")??zalandoCategoryHint(ogTitle):strictArticle?.retailer==="newbalance"?"Shoes":inferCategory(ogTitle);
  const pathProduct = productDetailPath(page) && !!pathCategory && !!ogTitle && (images.some(Boolean)||!!strictArticle&&exactOgProduct) &&
    (!newlyRecognised||(strictArticle?strictPageEvidence:productLinkRelation([meta.get("og:url")],page,ignoreParameter)==="exact"));
  const unstructuredProduct=ogProduct||(trustMicro&&productScopes===1&&(micro.has("name")||!!ogTitle));
  const isProduct = !!product || (unstructuredProduct&&(!strictCanonicalFallback||pathProduct)&&(!newlyRecognised||!ogProduct||exactOgProduct)) || pathProduct || !!skuFallback || !!asicsFallback;
  if (!isProduct) return null;
  // If the HTML exceeded the existing byte cap, accept only explicit product
  // identity from complete metadata within the bounded prefix.
  if (options.requireExplicitIdentity && !(product && selection.relation === "exact") && !exactOgProduct && !asicsFallback) return null;
  const uniqlo = retailerUrl(page.href)?.retailer === "uniqlo";
  const rawName = clean(product?.name ?? group?.name ?? (trustMicro ? micro.get("name") : undefined) ?? (asicsFallback?.name || ogTitle || skuFallback?.title), 300);
  const fullName = uniqlo ? rawName.replace(/\s*\|\s*UNIQLO(?:\s+[A-Z]{2})?$/i, "").trim() : rawName;
  const name = fullName.slice(0, 70);
  if (!name) return null;
  const retailer = shops[shopId ?? ""];
  const props = list(product?.additionalProperty).map(record).filter((entry): entry is RecordValue => !!entry);
  const property = (names: RegExp) => props.find(entry => names.test(normalize(clean(entry.name ?? entry.propertyID))))?.value;
  const ownMetadataOnly = selection.matchedVariant||((zaraVersion||!!strictArticle)&&!!product);
  const microValue = (key: string) => trustMicro && !ownMetadataOnly ? micro.get(key) : undefined;
  const metaValue = (key: string) => !ownMetadataOnly&&strictPageEvidence ? meta.get(key) : undefined;
  const brandValue = product?.brand ?? group?.brand ?? microValue("brand") ?? metaValue("product:brand") ?? property(/^(brand|merk|marque|marke|marca)$/) ?? skuFallback?.brand ?? asicsFallback?.brand;
  const brand = clean(record(brandValue)?.name ?? brandValue, 50) || (uniqlo ? "UNIQLO" : retailer?.ownBrand ? retailer.name : "");
  const colorText = list(product?.color ?? product?.colour ?? property(/^(colou?r|kleur(?:detail)?|couleur|farbe|colore|coloris)$/) ?? microValue("color") ?? metaValue("product:color") ?? metaValue("product:colour") ?? asicsFallback?.colorText).map(color => clean(record(color)?.name ?? color,150)).filter(Boolean).join(" ");
  const categoryText = list(product?.category ?? group?.category ?? microValue("category") ?? metaValue("product:category") ?? property(/^(category|categorie|kategorie|categoria|product type|producttype)$/)).map(category => clean(record(category)?.name ?? category)).join(" ");
  const patternText = clean(product?.pattern ?? property(/^(pattern|patroon|print|motif|muster|fantasia)$/) ?? microValue("pattern"));
  const explicitColors = inferColors(colorText);
  const selectedColors = inferColors(uniqloVariantColour(page, html));
  const titleColors = ownMetadataOnly && !clean(product?.name) ? [] : inferTitleColors(fullName);
  const unresolvedVariant = !!product && selection.relation === "path" && hasMeaningfulProductVariant(page);
  // A proven product can have a descriptive colour-bearing slug even when its
  // shop uses ordinary HTML rather than the optional Shopify Ajax API.
  const slugPath = /\/products\/[a-z0-9][a-z0-9-]{0,180}\/?$/i.test(page.pathname);
  let slug = page.pathname.split("/").filter(Boolean).pop() ?? "";
  try { slug = decodeURIComponent(slug); } catch { /* Keep the original pathname. */ }
  const slugColors = !strictArticle&&(productDetailPath(page) || (slugPath && !!product)) && !groups.length
    ? inferColors(slug.replace(/-/g," ")) : [];
  const colors = selectedColors.length ? selectedColors : selection.ambiguous || unresolvedVariant ? [] : explicitColors.length
    ? refineColors(explicitColors, titleColors, shopId) : titleColors.length ? titleColors : slugColors;
  const category = strictArticle?.retailer==="zalando"?zalandoCategoryHint(categoryText)??zalandoCategoryHint(fullName):
    strictArticle?.retailer==="newbalance"?"Shoes":inferCategory(fullName) ?? inferCategory(categoryText) ?? asicsFallback?.category;
  if (isNonClothing(fullName, category)) return null;
  const imageObjects = list(product?.image).map(value=>resolveLinkedImage(value,page,linkedImages));
  const imageValues = imageObjects.map(imageValue);
  // A selected structured variant may not use a parent product's OG image.
  const matchedVariant = selection.matchedVariant;
  const embedded = selection.ambiguous || matchedVariant ? [] : embeddedSkuGallery(html,page);
  const selectedSku=clean(product?.sku,64);
  // Expand a specifically selected structured variant only when its SKU is
  // explicit and different from the parent and all sibling variant SKUs.
  const variantSkuProven=matchedVariant&&!!group&&/^[a-z0-9][a-z0-9._-]{5,63}$/i.test(selectedSku)&&
    clean(group.sku,64).toLowerCase()!==selectedSku.toLowerCase()&&variantsOf(group).filter(entry=>entry!==product).every(entry=>{
      const other=clean(entry.sku,64);return !!other&&other.toLowerCase()!==selectedSku.toLowerCase();
    });
  const hasVariantParameter=hasMeaningfulProductVariant(page);
  const extraViews=!strictArticle&&!selection.ambiguous&&!unresolvedVariant&&(!hasVariantParameter&&!matchedVariant||variantSkuProven)
    ? sameArticleGallery(html,page,imageValues.length?imageValues:exactOgProduct&&!matchedVariant?images:[],variantSkuProven?selectedSku:undefined):[];
  const gallery = exactSku(page) || uniqlo ? [...galleryImageValues(html),...embedded.map(imageValue)].filter(value => {
    try {
      const link = new URL(value, page);
      // Do not collect arbitrary unrelated page images. For UNIQLO the
      // gallery must be a CDN asset of the exact product on the pasted URL.
      if (uniqlo) {
        const selected=uniqloPhotoSelection(page);
        if(selected)return matchesUniqloPhotoSelection(link,selected);
        const id = page.pathname.match(/\/products\/E(\d{5,})/i)?.[1];
        const code = page.searchParams.get("colorDisplayCode");
        return !!id && !!code && /^\d{2}$/.test(code) && link.hostname === "image.uniqlo.com" &&
          link.pathname.includes("/imagesgoods/" + id + "/") &&
          new RegExp("(?:^|[a-z])goods_" + code + "(?:[_.-]|$)", "i").test(imageFilename(link));
      }
      return /\.(?:jpe?g|png|webp)$/i.test(link.pathname);
    } catch { return false; }
  }) : [];
  // A verified, colour-specific product ID may establish gallery membership
  // even when the retailer's metadata publishes only a tiny primary image.
  // Never broaden a specifically requested or unresolved variant.
  const safeGallery=!strictArticle&&!selection.ambiguous&&!unresolvedVariant&&!matchedVariant&&!hasVariantParameter&&
    (!!product||exactOgProduct||((shopId==="jbc"||shopId==="as"||shopId==="selected"||shopId==="gant")&&pathProduct));
  const knownGallery=(link:URL)=>{
    if(shopId==="brooklyn")return !!brooklynPhotoSource(link,page);
    if(shopId==="pmelegend")return !!pmePhotoAsset(link,page);
    if(shopId==="scotchsoda")return !!scotchPhotoLabel(link,page);
    if(shopId==="jbc")return !!jbcPhotoAsset(link,page);
    if(shopId==="as")return !!asosPhotoAsset(link,page);
    if(shopId==="selected")return selectedPhotoAsset(link,page);
    if(shopId==="gant")return !hasMeaningfulProductVariant(page)&&!!gantPhotoAsset(link,page);
    return false;
  };
  const exactGalleryObjects=safeGallery&&(shopId==="brooklyn"||shopId==="pmelegend"||shopId==="scotchsoda"||shopId==="jbc"||shopId==="as"||shopId==="selected"||shopId==="gant")?embeddedSkuGallery(html,page,knownGallery):[];
  // PME Legend also publishes the literal imgproxy URLs in serialized page
  // data. Read only the observed static route from the bounded HTML, then
  // apply the same exact-article/colour/source validation. Never execute JS.
  const publishedPme:string[]=[];
  if(safeGallery&&shopId==="pmelegend"){
    const normalized=decode(html).replace(/\\u002f/gi,"/").replace(/\\u0026/gi,"&").replace(/\\\//g,"/");
    const seen=new Set<string>();
    for(const match of normalized.matchAll(/["'](https:\/\/webcdn\.justbrands\.nl\/imgproxy\/_\/w:\d{3,4}\/plain\/https:\/\/(?:www\.)?pme-legend\.com\/media\/\d{10}\/catalog\/product\/upload\/[a-z0-9_-]+\.(?:jpe?g|png|webp))["']/gi)){
      if(seen.size>=100)break;
      try{if(knownGallery(new URL(match[1]))&&!seen.has(match[1])){seen.add(match[1]);publishedPme.push(match[1]);}}catch{/* malformed URL */}
    }
  }
  const exactGallery=safeGallery&&(shopId==="brooklyn"||shopId==="pmelegend"||shopId==="scotchsoda"||shopId==="jbc"||shopId==="as"||shopId==="selected"||shopId==="gant")?[...galleryImageValues(html),...exactGalleryObjects.map(imageValue),...publishedPme].filter(value=>{
    try{return knownGallery(new URL(value,page));}catch{return false;}
  }):[];
  // The explicitly matched Massimo variant may include the published
  // standalone image of this audited article even when its primary
  // structured image is an on-body photo. Require a proven existing
  // gallery anchor and exact canonical/variant identity.
  const auditedMassimoGallery=!selection.ambiguous&&!unresolvedVariant&&
    (product?selection.relation==="exact":exactOgProduct)&&
    (product?imageValues:images).some(value=>{try{return !!auditedMassimoAsset(new URL(value,page),page);}catch{return false;}})
    ?galleryImageValues(html).filter(value=>{try{return !!auditedMassimoAsset(new URL(value,page),page);}catch{return false;}}):[];
  const extraImageValues=[...extraViews.map(imageValue),...auditedMassimoGallery];
  let rawImages = selection.ambiguous ? [] : strictArticle ? (product?imageValues:images) : zaraVersion ? (product?imageValues:images) : matchedVariant ? [...imageValues,...extraImageValues] : unresolvedVariant ? gallery :
    [...imageValues, ...(skuFallback?.images ?? []), ...(asicsFallback?.images??[]), ...gallery, ...extraImageValues, ...exactGallery, ...(trustMicro ? microImages : []), ...images];
  if(strictArticle?.retailer==="only"&&!coherentOnlyPhotoAnchors(rawImages,page))rawImages=[];
  const acceptedIdentities=new Set(rawImages.map(value=>candidateIdentity(value,page)).filter(Boolean));
  const responsive=galleryImageValues(html).filter(value=>{const key=candidateIdentity(value,page);return !!key&&acceptedIdentities.has(key);});
  const sizedImages=[...rawImages,...responsive];
  const bellerosePreference=shopId==="bellerose"&&product&&selection.relation==="exact"&&safeGallery&&exactOgProduct&&!groups.length
    ?belleroseReportedGalleryPreference(page,fullName,imageValues,images[0]??""):null;
  const imageUrls = rankProductImages(sizedImages, page, collectImageHints(page, sizedImages, [...imageObjects,...embedded,...extraViews,...exactGalleryObjects], html),bellerosePreference);
  return { name, brand, colors, category, pattern: inferPattern(patternText + " " + fullName), imageUrls };
}

// Shopify's documented, public storefront Product Ajax API. Only known Shopify
// retailer domains are enabled; never construct requests to arbitrary shops.
export function shopifyProductEndpoint(page: URL, retailer: string): URL | null {
  if (!shops[retailer]?.shopify || !retailerUrl(page.href, retailer)) return null;
  const match = page.pathname.match(/^\/(?:([a-z]{2}(?:-[a-z]{2})?)\/)?(?:collections\/[a-z0-9-]+\/)?products\/([a-z0-9][a-z0-9-]{0,180})\/?$/i);
  if (!match) return null;
  return new URL((match[1] ? "/" + match[1] : "") + "/products/" + match[2] + ".js", page.origin);
}

// Dstrezzed's observed Product Ajax gallery uses an article/colour prefix
// followed by a view index and explicit halfbody/fullbody/flatshot/detail
// label. Only URLs actually published for this product enter the result.
// Never strip the colour code, invent a filename, use a neighbouring
// gallery directory or ignore an unknown content selector.
function dstrezzedGalleryFamily(value:string,page:URL):string|null{
  if(!value)return null;
  try{
    const u=retailerUrl(new URL(value,page).href,"dstrezzed",true)?.url;
    if(!u||!(u.hostname==="cdn.shopify.com"&&/^\/s\/files\/\d+\/\d+\/\d+\/\d+\/(?:files|products)\//i.test(u.pathname)||
       (u.hostname==="www.dstrezzed.com"||u.hostname==="dstrezzed.com")&&/^\/cdn\/shop\/(?:files|products)\//i.test(u.pathname)))return null;
    if([...u.searchParams.entries()].some(([key,val])=>!["v","width","height","w","h"].includes(key)||!/^\d{1,16}$/.test(val)))return null;
    const prefix=imageFilename(u).match(/^(\d{6,10}_[a-z0-9]{2,8})_\d{1,2}_(?:halfbody_front|fullbody_(?:front|back)|flatshot|detail)(?:_\d{1,2})?\.(?:jpe?g|png|webp)$/i)?.[1];
    return prefix?u.origin+u.pathname.slice(0,u.pathname.lastIndexOf("/")+1)+prefix:null;
  }catch{return null;}
}

// JSON numbers outside JavaScript's safe integer range have already lost
// variant identity. Keep published decimal strings exact; accept numeric IDs
// only when JavaScript can represent them without rounding.
function exactShopifyId(value:unknown):string|null{
  if(typeof value==="string")return /^[1-9]\d{0,19}$/.test(value)?value:null;
  return typeof value==="number"&&Number.isSafeInteger(value)&&value>0?String(value):null;
}

export function parseShopifyProduct(value: unknown, page: URL) {
  const product = record(value);
  if (!product || !exactShopifyId(product.id) || typeof product.handle !== "string" ||
    !page.pathname.replace(/\/$/, "").endsWith("/products/" + product.handle)) return null;
  const title = clean(product.title, 300);
  if (!title) return null;
  const type = clean(product.type);
  const category = inferCategory(type) ?? inferCategory(title);
  if (isNonClothing(title, category)) return null;
  const rawVariants=list(product.variants);
  const variants = rawVariants.slice(0, 250).map(record).filter((entry): entry is RecordValue => !!entry);
  const variantIdCounts=new Map<string,number>();
  for(const entry of variants){const id=exactShopifyId(entry.id);if(id)variantIdCounts.set(id,(variantIdCounts.get(id)??0)+1);}
  const uniqueVariantIds=new Set([...variantIdCounts].filter(([,count])=>count===1).map(([id])=>id));
  // Shopify Ajax can return at most 250 variants. Do not treat that boundary
  // as proof that the palette or SKU uniqueness is complete.
  const variantListMayBeTruncated=rawVariants.length>=250;
  const returnedVariantIdentity=rawVariants.slice(0,250).length===variants.length&&variantIdCounts.size===variants.length&&uniqueVariantIds.size===variants.length;
  const completeVariantIdentity=rawVariants.length===variants.length&&returnedVariantIdentity;
  // A product URL can carry a selector even when the Ajax endpoint itself
  // is unqualified. Never treat an unresolved explicit selector as a bare
  // product URL (especially when the default photo is another colour).
  const selectors=[...page.searchParams.entries()].filter(([key])=>isProductVariantParameter(key)).map(([key,value])=>[key.toLowerCase(),value] as const);
  const hasSelection=selectors.length>0;
  const variantId=selectors.find(([key])=>key==="variant")?.[1]??null;
  const requestedSku=selectors.find(([key])=>key==="sku")?.[1]??null;
  const colorSelectors=selectors.filter(([key])=>/^(?:colou?r|selectedcolor)$/.test(key));
  const colorLabel=(value:string)=>normalize(value).replace(/[\s-]+/g," ").trim();
  const invalidSelectors=new Set(selectors.map(([key])=>key)).size!==selectors.length||colorSelectors.length>1||
    selectors.some(([key,value])=>!["variant","sku","color","colour","selectedcolor"].includes(key)||!value.trim())||
    variantId!==null&&!/^\d+$/.test(variantId);
  const shopId=retailerUrl(page.href)?.retailer;
  const primary = imageValue(product.featured_image);
  const options = list(product.options).map(record).filter((entry): entry is RecordValue => !!entry);
  const colorOption = options.find(option => /^(?:colou?r|kleur|couleur|farbe|colore|coloris)$/i.test(clean(option.name)));
  const index = Number(colorOption?.position ?? (colorOption ? options.indexOf(colorOption) + 1 : 0));
  const variantColor = (entry?: RecordValue) => entry && Number.isInteger(index) && index >= 1 && index <= 3
    ? clean(list(entry.options)[index - 1] ?? entry["option" + index]) : "";
  const colorValues = colorOption ? [...new Set([...list(colorOption.values).map(value => clean(value)), ...variants.map(variantColor)].filter(Boolean))] : [];
  const matchingVariants=hasSelection&&!invalidSelectors?variants.filter(entry=>
    (variantId===null||exactShopifyId(entry.id)===variantId)&&
    (requestedSku===null||typeof entry.sku==="string"&&entry.sku.trim().toUpperCase()===requestedSku.trim().toUpperCase())&&
    (!colorSelectors.length||!!variantColor(entry)&&colorLabel(variantColor(entry)!)===colorLabel(colorSelectors[0][1]))
  ): [];
  // A name-based selector may identify several sizes. Accept them only if
  // they establish one exact published colour label; similar inferred hex
  // values (or repeated/conflicting variant IDs) are not equivalent.
  const matchedLabels=new Set(matchingVariants.map(entry=>normalize(variantColor(entry)??"").trim()));
  const matchingSkuVariants=requestedSku===null?[]:variants.filter(entry=>typeof entry.sku==="string"&&entry.sku.trim().toUpperCase()===requestedSku.trim().toUpperCase());
  const uniqueVariantId=variantId===null||variants.filter(entry=>exactShopifyId(entry.id)===variantId).length===1&&uniqueVariantIds.has(variantId);
  const uniqueSku=requestedSku===null||variantId!==null
    ?requestedSku===null||matchingSkuVariants.filter(entry=>exactShopifyId(entry.id)===variantId).length===1
    :!variantListMayBeTruncated&&matchingSkuVariants.length===1;
  const exactSingleMatch=matchingVariants.length===1&&(variantId!==null||requestedSku!==null);
  const colourOnlyMatch=variantId===null&&requestedSku===null&&!variantListMayBeTruncated&&completeVariantIdentity&&matchingVariants.length>0&&matchedLabels.size===1&&!matchedLabels.has("");
  const explicitVariant=returnedVariantIdentity&&uniqueVariantId&&uniqueSku&&(exactSingleMatch||colourOnlyMatch)
    ? matchingVariants.find(entry=>!!imageValue(entry.featured_image))??matchingVariants[0]:undefined;
  const unknownVariant=hasSelection&&!explicitVariant;
  const uncertainDefault=variantListMayBeTruncated&&!hasSelection;
  // A bare Dstrezzed URL displays its explicitly published primary colour.
  // Infer metadata only when the primary photo identifies one unique named
  // colour among the featured variant images. Other stores retain the
  // existing ambiguous-variant behaviour.
  const defaultFamily=shopId==="dstrezzed"&&!hasSelection&&!variantListMayBeTruncated?dstrezzedGalleryFamily(primary,page):null;
  const defaults=defaultFamily?variants.filter(entry=>dstrezzedGalleryFamily(imageValue(entry.featured_image),page)===defaultFamily):[];
  const defaultColors=new Set(defaults.map(variantColor).map(normalize));
  const variant=explicitVariant??(!variantListMayBeTruncated&&defaults.length&&defaultColors.size===1&&!defaultColors.has("")?defaults[0]:undefined);
  const selectedColor = variantColor(variant);
  const titleColors = inferTitleColors(title);
  // Without a variant colour label, a parent title or gallery may describe
  // another option. Only a sole variant with no colour option is unambiguous.
  const selectionWithoutColourProof=hasSelection&&!selectedColor&&(variants.length>1||!!colorOption);
  const colors = unknownVariant||uncertainDefault||selectionWithoutColourProof ? [] : selectedColor ? inferColors(selectedColor) :
    colorValues.length > 1 ? [] : colorValues.length === 1 ? inferColors(colorValues[0]) :
      titleColors.length ? titleColors : inferColors(product.handle.replace(/-/g, " "));
  const variantImage = imageValue(variant?.featured_image);
  const ambiguous = colorValues.length > 1 || unknownVariant || uncertainDefault || variantListMayBeTruncated&&hasSelection || selectionWithoutColourProof || (!!colorOption && variants.some(entry => !variantColor(entry)));
  const imageObjects = [product.featured_image, ...list(product.images)];
  // Some storefronts supply additional image descriptions in media entries.
  // They may enrich a known image, never introduce unrelated colour variants.
  const mediaObjects = list(product.media).map(record)
    .filter((entry): entry is RecordValue => !!entry && entry.media_type === "image")
    .map(entry => ({ ...entry, src: imageValue(entry.src ?? entry.preview_image ?? entry.url ?? entry.imageUrl), alt: entry.alt ?? entry.altText ?? entry.alt_text ?? record(entry.preview_image)?.alt ?? record(entry.preview_image)?.altText ?? record(entry.preview_image)?.alt_text }));
  const sameColorVariants = selectedColor && !unknownVariant ? variants.filter(entry =>
    variantColor(entry) && normalize(variantColor(entry)) === normalize(selectedColor)) : [];
  const sameColorImages = sameColorVariants.map(entry => entry.featured_image);
  // The selected colour may have different featured views for different
  // sizes. Accept those explicitly associated views, never guess from a
  // shared parent gallery or a similar colour name.
  // Accept explicit image/media-to-variant mappings only if every associated
  // ID belongs to the selected colour; reject conflicting assignments.
  const exactVariantSelector=variantId!==null||requestedSku!==null;
  const selectedIds=exactVariantSelector&&variant?[variant]:selectedColor?sameColorVariants:variant?[variant]:[];
  const allowedVariantIds=new Set(selectedIds.map(entry=>exactShopifyId(entry.id)).filter((id):id is string=>!!id&&uniqueVariantIds.has(id)));
  const associations=new Map<string,{url:string;ids:Set<string>;valid:boolean}>();
  for(const entry of [...imageObjects,...mediaObjects,...variants.map(variant=>variant.featured_image)]){
    const object=record(entry),mappings=[object?.variant_ids,object?.variantIds].filter(ids=>ids!==undefined);
    if(!mappings.some(ids=>!Array.isArray(ids)||ids.length>0))continue;
    const url=imageValue(entry),key=candidateIdentity(url,page);
    if(!key)continue;
    const prior=associations.get(key)??{url,ids:new Set<string>(),valid:true};
    for(const ids of mappings){
      if(!Array.isArray(ids)){prior.valid=false;continue;}
      for(const id of ids){
        const exactId=exactShopifyId(id);
        if(!exactId||!uniqueVariantIds.has(exactId))prior.valid=false;
        else prior.ids.add(exactId);
      }
    }
    associations.set(key,prior);
  }
  const otherImages=new Set(variants.filter(entry=>{const id=exactShopifyId(entry.id);return !id||!allowedVariantIds.has(id);}).map(entry=>candidateIdentity(imageValue(entry.featured_image),page)).filter(Boolean));
  const associatedViews=[...associations.entries()].filter(([key,entry])=>entry.valid&&entry.ids.size>0&&!otherImages.has(key)&&[...entry.ids].every(id=>allowedVariantIds.has(id))).map(([,entry])=>entry.url);
  const productImages = [primary, ...imageObjects.map(imageValue), ...mediaObjects.map(imageValue)];
  const selectedFamily=shopId==="dstrezzed"&&!unknownVariant&&!uncertainDefault&&!selectionWithoutColourProof?dstrezzedGalleryFamily(!hasSelection?primary:variantImage,page):null;
  // Do not admit an explicitly contradictory colour or variant association,
  // even when a filename appears to match the selected article family.
  const familyConflict=!!selectedFamily&&(selectedColor?
    variants.some(entry=>variantColor(entry)&&normalize(variantColor(entry))!==normalize(selectedColor)&&dstrezzedGalleryFamily(imageValue(entry.featured_image),page)===selectedFamily):
    defaultColors.size>1);
  const exactFamilyViews=selectedFamily&&!familyConflict?productImages.filter(value=>{
    if(dstrezzedGalleryFamily(value,page)!==selectedFamily)return false;
    const key=candidateIdentity(value,page);
    const association=key?associations.get(key):undefined;
    return !!key&&!otherImages.has(key)&&(!association||(association.valid&&allowedVariantIds.size>0&&[...association.ids].every(id=>allowedVariantIds.has(id))));
  }):[];
  // Even a featured variant image is not evidence when the same file is
  // explicitly assigned to another colour or to contradictory variant IDs.
  const provenVariantViews=[variantImage,...sameColorImages.map(imageValue)].filter(value=>{
    const key=candidateIdentity(value,page);
    const association=key?associations.get(key):undefined;
    return !!key&&!otherImages.has(key)&&(!association||association.valid&&allowedVariantIds.size>0&&[...association.ids].every(id=>allowedVariantIds.has(id)));
  });
  // Even a positively single-colour gallery cannot override explicit
  // contradictory variant associations. An unassigned gallery view is
  // eligible only when no unresolved colour ambiguity remains.
  const unselectedGalleryIds=!hasSelection&&!variantListMayBeTruncated&&!ambiguous?uniqueVariantIds:allowedVariantIds;
  const unselectedOtherImages=new Set(variants.filter(entry=>{const id=exactShopifyId(entry.id);return !id||!unselectedGalleryIds.has(id);}).map(entry=>candidateIdentity(imageValue(entry.featured_image),page)).filter(Boolean));
  const selectedGallery=[variantImage,...productImages].filter(value=>{
    const key=candidateIdentity(value,page),association=key?associations.get(key):undefined;
    const permittedIds=hasSelection?allowedVariantIds:unselectedGalleryIds;
    const other=hasSelection?otherImages:unselectedOtherImages;
    return !!key&&!other.has(key)&&(!association||association.valid&&(!hasSelection?association.ids.size>0:true)&&[...association.ids].every(id=>permittedIds.has(id)));
  });
  const rawImages = unknownVariant ? [] : ambiguous
    ? [...provenVariantViews,...associatedViews,...exactFamilyViews] : selectedGallery;
  // Use only the ordered images of the exact one-colour product. A
  // conflicting media order or variant association disables the preference.
  const ordered=list(product.images).map(imageValue);
  const knownVariantIds=uniqueVariantIds;
  const sameMediaOrder=!mediaObjects.length || mediaObjects.length===ordered.length &&
    mediaObjects.every((entry,index)=>candidateIdentity(imageValue(entry),page)===candidateIdentity(ordered[index],page));
  const safeBelleroseGallery=shopId==="bellerose"&&!hasSelection&&!ambiguous&&
    colorValues.every(value=>/\bmountain\b|^dark green$/i.test(value))&&sameMediaOrder&&
    [...associations.values()].every(entry=>entry.valid&&[...entry.ids].every(id=>knownVariantIds.has(id)));
  const bellerosePreference=safeBelleroseGallery?belleroseReportedGalleryPreference(page,title,ordered,primary):null;
  const imageUrls = rankProductImages(rawImages, page, collectImageHints(page, rawImages, [
    ...imageObjects, ...mediaObjects, ...sameColorImages, variant?.featured_image,
  ]),bellerosePreference);
  return {
    name: title.slice(0, 70), brand: clean(product.vendor, 50) || (shops[retailerUrl(page.href)?.retailer ?? ""]?.ownBrand ? shops[retailerUrl(page.href)!.retailer].name : ""), colors,
    category,
    pattern: inferPattern(title + " " + type), imageUrls,
  };
}

