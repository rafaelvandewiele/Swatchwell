import { finalCatalogRoute, hackettStyle, hackettSelection, brooksArticle, sarenzaArticle, finalMediaPath, finalMediaAsset, finalMediaRetailer, innoEditorialMedia } from "./final-retailer.ts";
import { vansArticle, timberlandArticle, snipesArticle, snipesFootwearArticle, footwearMediaHost, footwearMediaAsset } from "./footwear-retailer.ts";
import { columbiaStyle, columbiaSelection } from "./columbia-selection.ts";
import { kiabiProduct, clarksArticle, remainingMediaPath, remainingMediaAsset } from "./remaining-retailer-media.ts";
import { northFaceStyle, northFaceArticle, northFaceMediaHost, northFaceMediaAsset, jdSportsArticle, jdSportsFootwearArticle } from "./outdoor-retailer.ts";
import { catalogProductRoute, primarkArticle, primarkMediaAsset } from "./catalog-retailer.ts";
import { denimArticlePath, denimMediaHost } from "./denim-retailer.ts";
import { dickiesStorefront, dickiesArticle, nextArticle, followupMediaHost, followupMediaAsset, followupPageAsset, followupFullSize, followupPhotoLabel } from "./retailer-media-followup.ts";
import { replayProductPath } from "./replay-route.ts";
// Pure product parsing and URL policy. Never execute scripts from retailer pages.
import { retailers as shops } from "./retailers.ts";
import { isProductVariantParameter, productLinkRelation, consistentProductLinkRelation, compatibleParentRelation, selectStructuredProduct, jbcProductCode, jbcSelectedArticle, hasMeaningfulProductVariant, olympArticlePath, eternaArticle, seidenstickerProductPath, pumaProductPath, patagoniaProductPath, footLockerArticlePath, bossProductPath, zaraVariantParameter, zalandoArticleSku, zalandoStructuredRelation } from "./product-evidence.ts";
import { classifyPhoto } from "./image-view.ts";
import { mayerlineProductCode, mayerlineImageAsset, mayerlinePhotoSource } from "./mayerline-photo.ts";
import { MIN_PHOTO_SHORT_SIDE, MIN_PHOTO_LONG_SIDE } from "./image-quality.ts";
import { completeShopifyVariantList, shopifyGalleryScope, shopifySizeOnlyOption } from "./shopify-variant-policy.ts";
import { footLockerAsset, footLockerRenditionResolution } from "./footlocker-photo.ts";
import { nameitLegacyProductPath, bershkaProductPath, marcopoloProductPath, onlyProductArticle, onlyCdnAsset, onlyPagePhotoAsset, onlyProvenPhotoKeys, lolaLizaProductPath, converseListingPath, converseProductSku, converseCatalogPath, conversePhotoSource, converseAuditedPhotoLabel, weFashionProductPath, hemaProductPath, zalandoMediaPath, zalandoPhotoAsset, zalandoPhotoHint, mangoProductArticle, arketProductPath, decathlonProductPath, mangoCdnAsset, mangoPagePhotoAsset, mangoPublishedPhotoLabel } from "./retailer-pdp-evidence.ts";
import { zalandoCategoryHint } from "./zalando-category.ts";
import { lacosteProductRoute, lacosteSelection } from "./lacoste-article.ts";
import { cosArticlePath, levisArticlePath, dieselArticlePath, newBalanceProductRoute, newBalanceSelection, torfsArticlePath, carharttArticlePath, birkenstockProductPath, birkenstockArizonaPath, fredPerryArticlePath } from "./fashion-article.ts";
import { birkenstockMediaPath, birkenstockPhotoAsset, birkenstockPagePhotoAsset, birkenstockPublishedPhotoLabel, fredPerryMediaPath, fredPerryPagePhotoAsset, fredPerryPublishedPhotoLabel } from "./shoe-media.ts";
import { levisPhotoAsset, levisPagePhotoAsset, levisPublishedPhotoLabel } from "./levis-photo.ts";
import { dieselMediaPath, dieselPagePhotoAsset, newBalanceMediaPath, newBalancePhotoAsset, newBalancePagePhotoAsset } from "./fashion-media.ts";
import { aboutYouProductId, tommyProductSku, aboutYouPhotoAsset } from "./marketplace-product.ts";
import { lacostePhotoAsset, lacostePagePhotoAsset, adidasProductArticle, adidasPhotoAsset, adidasPagePhotoAsset } from "./retailer-article-media.ts";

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
function footLockerPhotoSource(url:URL,page:URL):URL|null{
  const path=footLockerArticlePath(page),id=path?.match(/(\d{12})\.html$/)?.[1];
  if(!id||hasMeaningfulProductVariant(page)||!footLockerAsset(url)||!url.pathname.startsWith("/is/image/FLDM/"+id+"_"))return null;
  // Adobe's documented scl=1 requests the same view without rescaling;
  // no different asset, artificial enlargement or relaxed byte limit.
  const source=new URL(url.href);
  source.searchParams.delete("wid");source.searchParams.delete("hei");
  source.searchParams.set("scl","1");source.searchParams.sort();
  return source;
}
function adidasMediaPath(url:URL):boolean{
  return url.hostname==="assets.adidas.com"&&url.pathname.startsWith("/images/w_");
}
function articleMediaPath(url:URL):boolean{
  return url.hostname==="lscoglobal.scene7.com"||url.hostname==="image1.lacoste.com"||adidasMediaPath(url);
}
function articleMediaAsset(url:URL,page:URL){
  return dieselMediaPath(url)?dieselPagePhotoAsset(url,page):newBalanceMediaPath(url)?newBalancePagePhotoAsset(url,page):url.hostname==="lscoglobal.scene7.com"?levisPagePhotoAsset(url,page):url.hostname==="image1.lacoste.com"?lacostePagePhotoAsset(url,page):adidasMediaPath(url)?adidasPagePhotoAsset(url,page):null;
}
function scopedRetailerImage(url:URL,retailer:string):boolean{
  if(finalMediaPath(url))return finalMediaRetailer(url)===retailer&&!!finalMediaAsset(url);
  if(denimMediaHost(url))return retailer===(url.hostname==="imageseu.lee.com"?"lee":"wrangler")&&!!followupMediaAsset(url);
  if(url.hostname==="xcdn.next.co.uk")return retailer==="next"&&!!followupMediaAsset(url);
  if(northFaceMediaHost(url))return retailer==="thenorthface"&&!!northFaceMediaAsset(url);
  if(footwearMediaHost(url))return retailer===(url.hostname==="assets.vans.eu"?"vans":"timberland")&&!!footwearMediaAsset(url);
  if(url.hostname==="lscoglobal.scene7.com")return retailer==="levis"&&!!levisPhotoAsset(url);
  if(url.hostname==="cdn.aboutstatic.com")return retailer==="aboutyou"&&aboutYouPhotoAsset(url);
  if(url.hostname==="image1.lacoste.com")return retailer==="lacoste"&&!!lacostePhotoAsset(url);
  if(adidasMediaPath(url))return retailer==="adidas"&&!!adidasPhotoAsset(url);
  if(zalandoMediaPath(url))return retailer==="zalando"&&!!zalandoPhotoAsset(url);
  if(url.hostname==="media.mango.com")return retailer==="mango"&&!!mangoCdnAsset(url);
  if(url.hostname==="images.only.com")return retailer==="only"&&!!onlyCdnAsset(url);
  if(url.hostname==="media.mayerline.be")return retailer==="mayerline"&&!!mayerlineImageAsset(url);
  if(url.hostname==="assets.footlocker.com")return retailer==="footlocker"&&footLockerAsset(url);
  if(url.hostname==="checkout.selected.com")return retailer==="selected"&&!!selectedCdnAsset(url);
  if(remainingMediaPath(url))return retailer===(url.hostname==="media.columbia.com"?"columbia":url.hostname==="static.kiabi.be"?"kiabi":"clarks")&&!!remainingMediaAsset(url);
  if(url.hostname==="cdn.media.amplience.net")return retailer==="primark"?!!primarkMediaAsset(url):retailer==="carharttwip"&&!!carharttPhotoAsset(url);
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
    if(image&&innoEditorialMedia(url))return null;
    if(image&&dickiesStorefront(url)&&!followupMediaAsset(url))return null;
    if(finalMediaPath(url)&&(!image||!finalMediaAsset(url)||retailer&&retailer!==finalMediaRetailer(url)))return null;
    const shop = Object.entries(shops).find(([name, entry]) =>
      (!retailer || name === retailer) &&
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
  ["navy(?: blue)?|marine(?:blauw|blau)?|bleu marine|donkerblauw(?:e)?|dunkelblau|tiefblau|dark blue|bleu fonce|midnight blue|blu navy|blu notte|blu scuro|azul marino|azul oscuro", "#172D50"],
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
  ["brown|(?:kaneel)?bruin(?:e)?|braun|marron|brun|marrone|moro|tabacco", "#79573E"],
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
    ["trousers?|pants|chinos?|jeans|shorts|(?:wandel|trainings|sport)?broek(?:en)?|pantalons?|pantaloni|pantalones|hose[n]?|bermudas?", "Trousers"],
    ["blazers?|jackets?|coats?|overcoats?|parkas?|jas(?:sen)?|mantels?|vestes?|manteaux?|jacken?|sakko|surchemises?|overshirts?|giacch[ae]|giubbott[oi]|cappott[oi]|chaquetas?|abrigos?", "Outerwear"],
    ["sneakers?|shoes?|loafers?|boots?|trainers?|schoenen|chaussures?|baskets? (?:basses?|hautes?)|schuhe|stiefel|scarpe|mocassini|zapatos|zapatillas|sandal(?:en|s)?|slippers?|flip[- ]flops?|clogs?|klompen|pantoffels?|mules|sandales?|tongs", "Shoes"],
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
  if (catalogProductRoute(page)||finalCatalogRoute(page)||northFaceStyle(page)||jdSportsArticle(page)||kiabiProduct(page)||clarksArticle(page)||columbiaStyle(page)||vansArticle(page)||timberlandArticle(page)||snipesArticle(page)) return true;
  if (shop === "mango" && mangoProductArticle(page)) return true;
  if (shop === "arket" && arketProductPath(page)) return true;
  if (shop === "decathlon" && decathlonProductPath(page)) return true;
  if (shop === "torfs" && torfsArticlePath(page)) return true;
  if (shop === "carhartt" && carharttArticlePath(page)) return true;
  if (shop === "birkenstock" && birkenstockProductPath(page)) return true;
  if (shop === "fredperry" && fredPerryArticlePath(page)) return true;
  if (shop === "cos" && cosArticlePath(page)) return true;
  if (shop === "levis" && levisArticlePath(page)) return true;
  if (shop === "diesel" && dieselArticlePath(page)) return true;
  if (shop === "newbalance" && newBalanceProductRoute(page)) return true;
  if (shop === "aboutyou" && aboutYouProductId(page)) return true;
  if (shop === "tommy" && tommyProductSku(page)) return true;
  if (shop === "lacoste") return !!lacosteSelection(page);
  if (shop === "adidas") return !!adidasProductArticle(page);
  if (shop === "wefashion") return weFashionProductPath(page);
  if (shop === "hema") return hemaProductPath(page);
  if (shop === "lolaliza") return lolaLizaProductPath(page);
  if (shop === "converse") return !!converseProductSku(page);
  if (shop === "xandres") return /^\/nl-(?:be|nl)\/products\/[a-z0-9-]{3,180}-(?:\d{5}|ess\d{3})-\d{2}-\d{4}\/?$/i.test(path);
  if (shop === "mayerline") return !!mayerlineProductCode(page);
  if (shop === "bershka") return bershkaProductPath(page);
  if (shop === "marcopolo") return marcopoloProductPath(page);
  if (shop === "nameit" && nameitLegacyProductPath(page)) return true;
  if (shop === "puma") return pumaProductPath(page);
  if (shop === "patagonia") return patagoniaProductPath(page);
  if (shop === "footlocker") return !!footLockerArticlePath(page);
  if (shop === "nike") return /^\/[a-z]{2}\/t\/[a-z0-9-]{3,180}-[a-z0-9]{6,12}(?:\/[a-z0-9]{6}-\d{3})?\/?$/i.test(path);
  if (shop === "gstar") return /^\/[a-z]{2}_[a-z]{2}\/shop\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9]{4,10}-[a-z0-9]{2,6}-[a-z0-9]{2,6}\/?$/i.test(path);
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
  if (shop === "dickies" && dickiesArticle(page) || shop === "next" && nextArticle(page) || (shop==="lee"||shop==="wrangler")&&denimArticlePath(page)) return true;
  if (shop === "replay" && replayProductPath(page)) return true;
  if (shop === "zalando") return !!zalandoArticleSku(page);
  return !!shop && !!shopifyProductEndpoint(page, shop);
}

// Compare the image's filename, not the surrounding product/CDN directory.
// A path containing "product" must never make a collar/detail photo rank higher.
function imageFilename(url: URL): string {
  const name = url.pathname.split("/").pop() ?? "";
  try { return decodeURIComponent(name).toLowerCase(); } catch { return name.toLowerCase(); }
}
// Do not associate opaque CDN URLs that differ in content-selecting query
// parameters. Only numeric sizing parameters are irrelevant to image identity.
function imageIdentity(url: URL, sku?: string): string {
  const params = new URLSearchParams(url.search);
  for (const key of ["sw", "sh", "width", "height", "w", "h"]) {
    if (params.getAll(key).length && params.getAll(key).every(value => /^\d{1,5}$/.test(value))) params.delete(key);
  }
  params.sort();
  return (sku ? imageFilename(url) : url.origin + url.pathname) + "?" + params.toString();
}
type ImageHints = Map<string, string[]>;
function candidateIdentity(value: string, page: URL): string | null {
  try {
    const retailer = retailerUrl(page.href)?.retailer;
    if (!retailer || !value || value.length > 2048) return null;
    const allowed = retailerUrl(new URL(value, page).href, retailer, true);
    if(!allowed)return null;
    if(followupMediaHost(allowed.url)||dickiesArticle(page)||nextArticle(page)||denimArticlePath(page)||primarkArticle(page)||northFaceStyle(page)||kiabiProduct(page)||clarksArticle(page)||columbiaStyle(page)||vansArticle(page)||timberlandArticle(page)||hackettStyle(page)||brooksArticle(page)||sarenzaArticle(page))return followupPageAsset(allowed.url,page)?.key??null;
    if(allowed.url.hostname==="cdn.aboutstatic.com"&&!aboutYouProductId(page))return null;
    if(birkenstockMediaPath(allowed.url)&&birkenstockProductPath(page))return birkenstockPagePhotoAsset(allowed.url,page)?.key??null;
    if(fredPerryMediaPath(allowed.url)&&fredPerryArticlePath(page))return fredPerryPagePhotoAsset(allowed.url,page)?.key??null;
    if(articleMediaPath(allowed.url))return articleMediaAsset(allowed.url,page)?.key??null;
    if(retailer==="zalando"&&zalandoMediaPath(allowed.url))return zalandoPhotoAsset(allowed.url)?.key??null;
    if(allowed.url.hostname==="media.mango.com")return mangoPagePhotoAsset(allowed.url,page)?.key??null;
    if(allowed.url.hostname==="images.only.com")return onlyPagePhotoAsset(allowed.url,page)?.key??null;
    if(retailer==="converse"&&converseCatalogPath(allowed.url))return conversePhotoSource(allowed.url,page)?.href??null;
    return (retailer==="jbc"?jbcPhotoAsset(allowed.url,page)?.href:
      retailer==="as"?asosPhotoAsset(allowed.url,page)?.href:
      retailer==="brooklyn"?brooklynPhotoSource(allowed.url,page)?.href:
      retailer==="pmelegend"?pmePhotoAsset(allowed.url,page)?.key:
      retailer==="lesdeux"?lesDeuxShopifySource(allowed.url)?.href:
      retailer==="footlocker"?footLockerPhotoSource(allowed.url,page)?.href:
      retailer==="mayerline"?mayerlinePhotoSource(allowed.url,page)?.href:undefined) ?? imageIdentity(allowed.url);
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

function imageResolution(url: URL): number {
  const width = Number(url.searchParams.get("sw") ?? url.searchParams.get("width") ?? url.searchParams.get("w") ?? 0);
  const height = Number(url.searchParams.get("sh") ?? url.searchParams.get("height") ?? url.searchParams.get("h") ?? 0);
  return Math.max(Number.isFinite(width) ? width : 0, Number.isFinite(height) ? height : 0);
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
  if(retailer==="paprika"&&!["paprika-shopping.be","www.paprika-shopping.be"].includes(url.hostname))return null;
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
  if(followupMediaHost(url)){
    const asset=followupMediaAsset(url);
    return !asset||!followupFullSize(asset);
  }
  if(birkenstockMediaPath(url)){
    const asset=birkenstockPhotoAsset(url);
    if(asset?.width!==null&&asset?.width!==undefined&&asset.height!==null&&
      (Math.min(asset.width,asset.height)<MIN_PHOTO_SHORT_SIDE||Math.max(asset.width,asset.height)<MIN_PHOTO_LONG_SIDE))return true;
  }
  const nbAsset=newBalancePhotoAsset(url);
  if(nbAsset&&nbAsset.width!==null&&nbAsset.width<MIN_PHOTO_LONG_SIDE)return true;
  if(url.hostname==="lscoglobal.scene7.com"){
    const asset=levisPhotoAsset(url);
    if(!asset||Math.min(asset.width,asset.height)<MIN_PHOTO_SHORT_SIDE||Math.max(asset.width,asset.height)<MIN_PHOTO_LONG_SIDE)return true;
  }else if(articleMediaPath(url)){
    const asset=url.hostname==="image1.lacoste.com"?lacostePhotoAsset(url):adidasPhotoAsset(url);
    if(!asset||asset.width<MIN_PHOTO_SHORT_SIDE)return true;
  }
  if(url.hostname==="media.mango.com"){
    const asset=mangoCdnAsset(url);
    if(!asset||asset.width<MIN_PHOTO_SHORT_SIDE)return true;
  }
  if(zalandoMediaPath(url)){
    const asset=zalandoPhotoAsset(url);
    if(!asset||asset.width!==null&&asset.width<MIN_PHOTO_SHORT_SIDE)return true;
  }
  // A full-size but explicitly blurred or very low-quality rendition is not
  // a replacement for a real product photograph. q is meaningful only on DIS.
  for(const key of ["blur","blurry","sblur","lqip"]){
    if(url.searchParams.getAll(key).some(value=>!/^(?:0|false|off)$/i.test(value)))return true;
  }
  const qualityKeys=/^\/dw\/image\/v2\//i.test(url.pathname)?["q","quality","qlt"]:["quality","qlt"];
  for(const key of qualityKeys){
    if(url.searchParams.getAll(key).some(value=>/^\d{1,3}$/.test(value)&&Number(value)<35))return true;
  }
  for(const key of ["sw","sh","width","height","w","h"]){
    if(url.searchParams.getAll(key).some(value=>/^\d{1,5}$/.test(value)&&Number(value)>0&&Number(value)<MIN_PHOTO_SHORT_SIDE))return true;
  }
  return false;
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
  const followup=followupPhotoLabel(url,page);
  if(followup)return followup;
  const shoeLabel=birkenstockPublishedPhotoLabel(url,page)||fredPerryPublishedPhotoLabel(url,page);
  if(shoeLabel)return shoeLabel;
  const levis=levisPublishedPhotoLabel(url,page);
  if(levis)return levis;
  const zalando=zalandoArticleSku(page)?zalandoPhotoHint(url):"";
  if(zalando)return zalando;
  const mango=mangoPublishedPhotoLabel(url,page);
  if(mango)return mango;
  const converse=converseAuditedPhotoLabel(url,page);
  if(converse)return converse;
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
  if(explicitThumbnail(url))return false;
  const retailer=retailerUrl(page.href)?.retailer;
  if(followupMediaHost(url)||followupMediaHost(requested)||dickiesArticle(page)||nextArticle(page)||denimArticlePath(page)||primarkArticle(page)||northFaceStyle(page)||kiabiProduct(page)||clarksArticle(page)||columbiaStyle(page)||vansArticle(page)||timberlandArticle(page)||hackettStyle(page)||brooksArticle(page)||sarenzaArticle(page)){
    const actual=followupPageAsset(url,page),expected=followupPageAsset(requested,page);
    return !!actual&&!!expected&&actual.key===expected.key&&followupFullSize(actual);
  }
  if(url.hostname==="cdn.aboutstatic.com"||requested.hostname==="cdn.aboutstatic.com"){
    return retailer==="aboutyou"&&!!aboutYouProductId(page)&&aboutYouPhotoAsset(url)&&aboutYouPhotoAsset(requested)&&imageIdentity(url)===imageIdentity(requested);
  }
  if(birkenstockProductPath(page)&&(birkenstockMediaPath(url)||birkenstockMediaPath(requested))){
    const expected=birkenstockPagePhotoAsset(requested,page),actual=birkenstockPagePhotoAsset(url,page);
    return !!expected&&!!actual&&expected.key===actual.key;
  }
  if(fredPerryArticlePath(page)&&(fredPerryMediaPath(url)||fredPerryMediaPath(requested))){
    const expected=fredPerryPagePhotoAsset(requested,page),actual=fredPerryPagePhotoAsset(url,page);
    return !!expected&&!!actual&&expected.key===actual.key;
  }
  if(articleMediaPath(url)||articleMediaPath(requested)||dieselArticlePath(page)||newBalanceProductRoute(page)){
    const expected=articleMediaAsset(requested,page),actual=articleMediaAsset(url,page);
    return !!expected&&!!actual&&expected.key===actual.key&&(actual.width===null||actual.width>=MIN_PHOTO_SHORT_SIDE);
  }
  if(retailer==="zalando"&&(zalandoMediaPath(url)||zalandoMediaPath(requested))){
    const expected=zalandoPhotoAsset(requested),actual=zalandoPhotoAsset(url);
    return !!expected&&!!actual&&expected.key===actual.key&&(actual.width===null||actual.width>=MIN_PHOTO_SHORT_SIDE);
  }
  if(retailer==="gant"&&gantProductKey(page)&&(gantStudioPath(url)||gantStudioPath(requested))){
    const kind=gantPhotoAsset(url,page);
    return !!kind&&kind!=="detail"&&kind===gantPhotoAsset(requested,page)&&imageIdentity(url)===imageIdentity(requested);
  }
  if(retailer==="converse"&&(converseCatalogPath(url)||converseCatalogPath(requested))){
    const expected=conversePhotoSource(requested,page),actual=conversePhotoSource(url,page);
    return !!expected&&!!actual&&expected.href===actual.href;
  }
  if(url.hostname==="media.mango.com"||requested.hostname==="media.mango.com"){
    const expected=mangoPagePhotoAsset(requested,page),actual=mangoPagePhotoAsset(url,page);
    return retailer==="mango"&&!!expected&&!!actual&&expected.key===actual.key&&actual.width>=MIN_PHOTO_SHORT_SIDE;
  }
  if(url.hostname==="images.only.com"||requested.hostname==="images.only.com"){
    const expected=onlyPagePhotoAsset(requested,page),actual=onlyPagePhotoAsset(url,page);
    return retailer==="only"&&!!expected&&!!actual&&actual.key===expected.key&&actual.width>=MIN_PHOTO_SHORT_SIDE;
  }
  if(url.hostname==="media.mayerline.be"||requested.hostname==="media.mayerline.be"){
    const expected=mayerlinePhotoSource(requested,page),actual=mayerlinePhotoSource(url,page);
    // Never accept the retailer\'s default-image SEO wrapper as a final response.
    return retailer==="mayerline"&&!!expected&&!!actual&&expected.href===actual.href&&actual.href===url.href;
  }
  if(url.hostname==="assets.footlocker.com"||requested.hostname==="assets.footlocker.com"){
    const expected=footLockerPhotoSource(requested,page),actual=footLockerPhotoSource(url,page);
    const resized=url.searchParams.has("wid")||url.searchParams.has("hei");
    return retailer==="footlocker"&&!!expected&&!!actual&&expected.href===actual.href&&
      (!resized||footLockerRenditionResolution(url,MIN_PHOTO_SHORT_SIDE,MIN_PHOTO_LONG_SIDE)>0);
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

function rankProductImages(raw: string[], page: URL, hints: ImageHints = new Map()): string[] {
  const retailer = retailerUrl(page.href)?.retailer;
  if (!retailer) return [];
  const sku = exactSku(page);
  const uniqloId = retailer === "uniqlo" ? page.pathname.match(/\/products\/E(\d{5,})/i)?.[1] : undefined;
  const requestedCode = uniqloId ? page.searchParams.get("colorDisplayCode") : null;
  const uniqloCode = requestedCode && /^\d{2}$/.test(requestedCode) ? requestedCode : null;
  const candidates: { url: URL; score: number; colourProof: number; resolution: number; index: number }[] = [];
  // Also consider explicitly published larger versions of the same accepted
  // asset. Generic gallery tags do not establish another product identity.
  for (const [index, value] of raw.entries()) {
    if (!value) continue;
    try {
      const url = new URL(value, page);
      const allowed = retailerUrl(url.href, retailer, true);
      if (!allowed) continue;
      const followupAsset=followupPageAsset(allowed.url,page);
      if((followupMediaHost(allowed.url)||dickiesArticle(page)||nextArticle(page)||denimArticlePath(page)||primarkArticle(page)||northFaceStyle(page)||kiabiProduct(page)||clarksArticle(page)||columbiaStyle(page)||vansArticle(page)||timberlandArticle(page)||hackettStyle(page)||brooksArticle(page)||sarenzaArticle(page))&&(!followupAsset||!followupFullSize(followupAsset)))continue;
      if(allowed.url.hostname==="cdn.aboutstatic.com"&&!aboutYouProductId(page))continue;
      const birkAsset=birkenstockPagePhotoAsset(allowed.url,page);
      if(birkenstockProductPath(page)&&birkenstockMediaPath(allowed.url)&&!birkAsset)continue;
      if(fredPerryArticlePath(page)&&fredPerryMediaPath(allowed.url)&&!fredPerryPagePhotoAsset(allowed.url,page))continue;
      const articleAsset=articleMediaAsset(allowed.url,page);
      if((articleMediaPath(allowed.url)||dieselArticlePath(page)||newBalanceProductRoute(page))&&!articleAsset)continue;
      const mangoAsset=allowed.url.hostname==="media.mango.com"?mangoPagePhotoAsset(allowed.url,page):null;
      if(allowed.url.hostname==="media.mango.com"&&!mangoAsset)continue;
      const zalandoAsset=retailer==="zalando"?zalandoPhotoAsset(allowed.url):null;
      if(retailer==="zalando"&&zalandoMediaPath(allowed.url)&&!zalandoAsset)continue;
      if(retailer==="gant"&&gantProductKey(page)&&gantStudioPath(allowed.url)&&!gantPhotoAsset(allowed.url,page))continue;
      if(allowed.url.hostname==="checkout.selected.com"&&!selectedPhotoAsset(allowed.url,page))continue;
      if(allowed.url.hostname==="images.only.com"&&!onlyPagePhotoAsset(allowed.url,page))continue;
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
      const mayerlineSource=retailer==="mayerline"?mayerlinePhotoSource(allowed.url,page):null;
      if(allowed.url.hostname==="media.mayerline.be"&&!mayerlineSource)continue;
      const footLockerSource=retailer==="footlocker"?footLockerPhotoSource(allowed.url,page):null;
      if(allowed.url.hostname==="assets.footlocker.com"&&!footLockerSource)continue;
      const converseSource=retailer==="converse"&&converseCatalogPath(allowed.url)?conversePhotoSource(allowed.url,page):null;
      if(retailer==="converse"&&converseCatalogPath(allowed.url)&&!converseSource)continue;
      const actualAsset=jbcSource??asosSource??footLockerSource??mayerlineSource??converseSource??brooklynSource??allowed.url;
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
      const classified=classifyPhoto(decodedFilename, photoSku, descriptions, primaryUniqlo, retailer === "tyrwhitt" && !!sku);
      const focusedLevis=allowed.url.hostname==="lscoglobal.scene7.com"&&articleAsset?.article==="005010165"&&articleAsset.view==="D1"&&classified.onBody&&classified.score>=0;
      const score=classified.score+(focusedLevis?1:0);
      if (score <= -100) continue;
      const shopifySource=shopifyPhotoSource(allowed.url,retailer);
      const original=jbcSource??asosSource??footLockerSource??mayerlineSource??converseSource??shopifySource??(retailer==="tyrwhitt"&&sku?tyrwhittOriginal(allowed.url):
        retailer==="uniqlo"&&colour===uniqloCode?uniqloOriginal(allowed.url,uniqloId,colour):
        retailer==="belbo"?belboOriginal(allowed.url):
        retailer==="brooklyn"?brooklynSource:retailer==="asics"?asicsOriginal(allowed.url,page):null);
      const candidate=original&&retailerUrl(original.href,retailer,true)?original:allowed.url;
      if(explicitThumbnail(candidate))continue;
      candidates.push({url: candidate, score, colourProof: uniqloCode && colour === uniqloCode ? 1 : 0, resolution: followupAsset?(followupAsset.width??Number.MAX_SAFE_INTEGER):birkAsset?(birkAsset.width===null?Number.MAX_SAFE_INTEGER:Math.max(birkAsset.width,birkAsset.height??0)):articleAsset?.width??mangoAsset?.width??(zalandoAsset?(zalandoAsset.width??Number.MAX_SAFE_INTEGER):pmeAsset?.resolution)??(jbcSource||asosSource||footLockerSource||mayerlineSource||converseSource||shopifySource||originalStatic(candidate)||original&&(retailer==="uniqlo"||retailer==="belbo"||retailer==="brooklyn")?Number.MAX_SAFE_INTEGER:imageResolution(candidate)), index});
      // If the original is unavailable or too large, retain the exact
      // published Magento rendition as a fallback; the resolution gate
      // still rejects its 265x265 colour tile.
      const footLockerFallback=footLockerSource?footLockerRenditionResolution(allowed.url,MIN_PHOTO_SHORT_SIDE,MIN_PHOTO_LONG_SIDE):0;
      if((shopifySource||footLockerFallback>0||converseSource||retailer==="belbo"||retailer==="brooklyn"||retailer==="asics")&&original&&candidate.href!==allowed.url.href&&!explicitThumbnail(allowed.url)){
        candidates.push({url:allowed.url,score,colourProof:0,resolution:footLockerFallback||imageResolution(allowed.url),index:index+0.5});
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
  const explicitSize=(url:URL)=>{
    if(followupMediaHost(url)){
      const asset=followupPageAsset(url,page);return !!asset&&asset.width!==null&&followupFullSize(asset);
    }
    if(articleMediaPath(url))return (articleMediaAsset(url,page)?.width??0)>=MIN_PHOTO_SHORT_SIDE;
    if(url.hostname==="media.mango.com")return (mangoPagePhotoAsset(url,page)?.width??0)>=MIN_PHOTO_SHORT_SIDE;
    if(retailer==="zalando"&&zalandoMediaPath(url)){
      const width=zalandoPhotoAsset(url)?.width;return typeof width==="number"&&width>=MIN_PHOTO_SHORT_SIDE;
    }
    const entries=[...url.searchParams].filter(([key])=>["sw","sh","width","height","w","h"].includes(key));
    return entries.length>0&&entries.every(([key,value])=>url.searchParams.getAll(key).length===1&&/^[1-9]\d{0,4}$/.test(value)&&Number(value)>=MIN_PHOTO_SHORT_SIDE);
  };
  for (const entry of ranked) {
    // SKU galleries can publish the same file with several sizing URLs.
    const source=retailer==="brooklyn"?brooklynPhotoSource(entry.url,page):null;
    const pme=retailer==="pmelegend"?pmePhotoAsset(entry.url,page):null;
    const shopifySource=shopifyPhotoSource(entry.url,retailer);
    const footLockerSource=retailer==="footlocker"?footLockerPhotoSource(entry.url,page):null;
    const onlySource=entry.url.hostname==="images.only.com"?onlyPagePhotoAsset(entry.url,page):null;
    const converseSource=retailer==="converse"?conversePhotoSource(entry.url,page):null;
    const zalandoAsset=retailer==="zalando"?zalandoPhotoAsset(entry.url):null;
    const key=followupPageAsset(entry.url,page)?.key??birkenstockPagePhotoAsset(entry.url,page)?.key??fredPerryPagePhotoAsset(entry.url,page)?.key??articleMediaAsset(entry.url,page)?.key??mangoPagePhotoAsset(entry.url,page)?.key??(zalandoAsset?zalandoAsset.key:onlySource?onlySource.key:converseSource?converseSource.href+(entry.url.href===converseSource.href?"#original":"#rendition"):footLockerSource?footLockerSource.href+(footLockerRenditionResolution(entry.url,MIN_PHOTO_SHORT_SIDE,MIN_PHOTO_LONG_SIDE)>0?"#rendition":"#original"):
      shopifySource?shopifySource.href+(shopifySource.href===entry.url.href?"#original":"#rendition"):source?source.href+(entry.url.hostname==="brooklyn.cdn.amplifydigital.be"?"#rendition":"#original"):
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
      if(url&&(/\.(?:jpe?g|png|webp)$/i.test(url.pathname)||carharttPhotoAsset(url)||asosPhotoAsset(url,page)||footLockerPhotoSource(url,page))&&matchesArticle(url)){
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
  const ogUrls:string[]=[];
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
    if(key==="og:url")ogUrls.push(attr.content??"");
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
  const zalando=shopId==="zalando";
  const lacoste=shopId==="lacoste"&&!!lacosteProductRoute(page);
  const adidas=shopId==="adidas"&&!!adidasProductArticle(page);
  const marketplace=shopId==="aboutyou"&&!!aboutYouProductId(page)||shopId==="tommy"&&!!tommyProductSku(page);
  const cos=shopId==="cos"&&!!cosArticlePath(page);
  const levis=shopId==="levis"&&!!levisArticlePath(page);
  const diesel=shopId==="diesel"&&!!dieselArticlePath(page);
  const nb=shopId==="newbalance"&&!!newBalanceProductRoute(page);
  const torfs=shopId==="torfs"&&!!torfsArticlePath(page);
  const carhartt=shopId==="carhartt"&&!!carharttArticlePath(page);
  const birkenstock=shopId==="birkenstock"&&birkenstockProductPath(page);
  const fred=shopId==="fredperry"&&!!fredPerryArticlePath(page);
  const replay=shopId==="replay"&&replayProductPath(page);
  const denim=(shopId==="lee"||shopId==="wrangler")&&!!denimArticlePath(page);
  const northface=shopId==="thenorthface"&&!!northFaceStyle(page);
  const jd=shopId==="jd"&&!!jdSportsArticle(page);
  const columbia=shopId==="columbia"&&!!columbiaStyle(page);
  const clarks=shopId==="clarks"&&!!clarksArticle(page);
  const kiabi=shopId==="kiabi"&&!!kiabiProduct(page);
  if(columbia&&!columbiaSelection(page))return null;
  const footwear=shopId==="vans"&&!!vansArticle(page)||shopId==="timberland"&&!!timberlandArticle(page);
  const snipes=shopId==="snipes"&&!!snipesArticle(page);
  const finalMedia=shopId==="hackett"&&!!hackettStyle(page)||shopId==="brooksbrothers"&&!!brooksArticle(page)||shopId==="sarenza"&&!!sarenzaArticle(page);
  if(shopId==="hackett"&&hackettStyle(page)&&!hackettSelection(page))return null;
  const followup=shopId==="dickies"&&!!dickiesArticle(page)||shopId==="next"&&!!nextArticle(page)||denim||shopId==="primark"&&!!primarkArticle(page)||northface||columbia||clarks||footwear||finalMedia;
  if(shopId==="dickies"&&dickiesStorefront(page)&&!followup)return null;
  const exactArticle=zalando||lacoste||adidas||marketplace||cos||levis||diesel||nb||torfs||carhartt||birkenstock||fred||replay||followup||jd||kiabi||snipes||catalogProductRoute(page)||finalCatalogRoute(page);
  if(nb&&!newBalanceSelection(page)?.style)return null;
  if(zalando&&!zalandoArticleSku(page)||lacoste&&!lacosteSelection(page))return null;
  if(shopId==="converse"&&converseListingPath(page))return null;
  const ignoreParameter = (key: string) => shopId === "tyrwhitt" && /^(?:sourceCode|pf|dwvar_[a-z0-9]+_(?:collarSize|cuffType|sleeveLength|variation-fit))$/i.test(key);
  const direct = candidates.filter(candidate => hasType(candidate, "Product"));
  const groups = candidates.filter(candidate => hasType(candidate, "ProductGroup"));
  const variantsOf = (candidate: RecordValue) => list(candidate.hasVariant).map(record)
    .filter((entry): entry is RecordValue => !!entry && hasType(entry, "Product"));
  const identityLinksFor=(candidate:RecordValue)=>[...list(candidate.url),...list(candidate.offers).flatMap(offer => list(record(offer)?.url))];
  const relation = (candidate: RecordValue) => {
    const links=identityLinksFor(candidate);
    if(zalando)return zalandoStructuredRelation(links,candidate.sku,page);
    const match=consistentProductLinkRelation(links,page,ignoreParameter);
    return exactArticle&&match!=="exact"?"unrelated":match;
  };
  const parentRelation=(candidate:RecordValue)=>{
    if(zalando&&typeof candidate.sku==="string"&&/^[a-z0-9]{9}-[a-z0-9]{3}$/i.test(candidate.sku.trim())&&candidate.sku.trim().toUpperCase()!==zalandoArticleSku(page))return "unrelated" as const;
    return compatibleParentRelation(identityLinksFor(candidate),page,ignoreParameter);
  };
  const selection = selectStructuredProduct(direct, groups, variantsOf, relation,parentRelation);
  const product = selection.product;
  const group = selection.group;
  const skuFallback = skuProductFallback(html, page);
  const asicsFallback=shopId==="asics"?asicsProductFallback(html,page,meta):null;
  const ogTitle = clean(meta.get("og:title"), 300);
  const ogProduct = /^product(?:[.:][a-z]+)?$/i.test(meta.get("og:type") ?? "") || meta.has("product:price:amount") || meta.has("product:retailer_item_id");
  // An exact Zalando article may have a renamed slug, but all published
  // page identity declarations must agree before borrowing OG details/photos.
  const canonicalLinks=exactArticle?[...html.matchAll(/<link\b[^>]*>/gi)].map(match=>attributes(match[0])).filter(attr=>attr.rel?.toLowerCase().split(/\s+/).includes("canonical")).map(attr=>attr.href??""):[];
  const identityLinks=[...ogUrls,...canonicalLinks];
  const exactOgIdentity=exactArticle?identityLinks.length>0&&identityLinks.every(link=>productLinkRelation([link],page,ignoreParameter)==="exact"):
    productLinkRelation([meta.get("og:url")],page,ignoreParameter)==="exact";
  const exactOgProduct = ogProduct && !!ogTitle && exactOgIdentity;
  // A list or an unrelated product is not proof of this page's garment.
  if (!product && candidates.length && !skuFallback && !exactOgProduct && !asicsFallback) return null;
  const zaraVersion=zaraVariantParameter(page,"v1");
  if(zaraVersion&&(selection.ambiguous||!(product?selection.relation==="exact":!candidates.length&&exactOgProduct)))return null;
  const explicitPumaSwatch=shopId==="puma"&&pumaProductPath(page)&&page.searchParams.has("swatch");
  const explicitRetailerVariant=zaraVersion||explicitPumaSwatch;
  // Unscoped microdata can describe the retailer\'s default colour instead
  // of the exact selected variant. Require variant-bound structured or OG data.
  const trustMicro = !exactArticle&&!explicitRetailerVariant&&(candidates.length === 0 || !!product);
  const observedNewPdp=exactArticle||(shopId==="mango"&&!!mangoProductArticle(page))||(shopId==="arket"&&arketProductPath(page))||(shopId==="decathlon"&&decathlonProductPath(page));
  const strictCanonicalFallback=observedNewPdp||["olymp","eterna","seidensticker","gant","superdry","lesdeux","stateofart","puma","patagonia","footlocker","nike","gstar","boss","mayerline","xandres","lolaliza","converse","zalando"].includes(shopId??"")||
    (shopId==="wefashion"&&weFashionProductPath(page))||(shopId==="hema"&&hemaProductPath(page));
  const newlyRecognised=strictCanonicalFallback||["as","jbc","cks","veritas","ca","asadventure"].includes(shopId??"")||
    (shopId==="selected"&&!!selectedProductKey(page))||((shopId==="vila"||shopId==="pieces")&&legacyBestsellerPdp(page))||
    (shopId==="nameit"&&nameitLegacyProductPath(page))||(shopId==="bershka"&&bershkaProductPath(page))||
    (shopId==="marcopolo"&&marcopoloProductPath(page))||(shopId==="only"&&!!onlyProductArticle(page));
  // An exact canonical product may publish its category separately from an
  // opaque model name (e.g. Converse). Never infer it from page navigation.
  const provenCategory=jd&&jdSportsFootwearArticle(page)||snipes&&snipesFootwearArticle(page)?"Shoes":denim?"Trousers":birkenstock&&birkenstockArizonaPath(page)?"Shoes":fred&&fredPerryArticlePath(page)?.includes("/article/M3600-")?"Polo shirts":undefined;
  const pathCategory=zalando?(zalandoCategoryHint(meta.get("product:category")??"")??zalandoCategoryHint(ogTitle)):(provenCategory||inferCategory(ogTitle)||inferCategory(meta.get("product:category")??""));
  const pathProduct = productDetailPath(page) && !!ogTitle && !!pathCategory && (images.some(Boolean)||exactArticle&&exactOgProduct) &&
    (!newlyRecognised||exactOgIdentity);
  const unstructuredProduct=ogProduct||(trustMicro&&productScopes===1&&(micro.has("name")||!!ogTitle));
  const isProduct = !!product || (unstructuredProduct&&(!strictCanonicalFallback||pathProduct)&&(!newlyRecognised||!ogProduct||exactOgProduct)) || pathProduct || !!skuFallback || !!asicsFallback;
  if (!isProduct) return null;
  // If the HTML exceeded the existing byte cap, accept only explicit product
  // identity from complete metadata within the bounded prefix.
  if (options.requireExplicitIdentity && !(product && selection.relation === "exact") && !exactOgProduct && !asicsFallback) return null;
  const uniqlo = retailerUrl(page.href)?.retailer === "uniqlo";
  const fallbackOgTitle=(exactArticle&&!exactOgIdentity||explicitRetailerVariant&&product&&!exactOgProduct)?"":ogTitle;
  const rawName = clean(product?.name ?? group?.name ?? (trustMicro ? micro.get("name") : undefined) ?? (asicsFallback?.name || fallbackOgTitle || skuFallback?.title), 300);
  const fullName = uniqlo ? rawName.replace(/\s*\|\s*UNIQLO(?:\s+[A-Z]{2})?$/i, "").trim() : rawName;
  const name = fullName.slice(0, 70);
  if (!name) return null;
  const retailer = shops[shopId ?? ""];
  const props = list(product?.additionalProperty).map(record).filter((entry): entry is RecordValue => !!entry);
  const property = (names: RegExp) => props.find(entry => names.test(normalize(clean(entry.name ?? entry.propertyID))))?.value;
  const ownMetadataOnly = selection.matchedVariant||(explicitRetailerVariant&&!!product);
  const microValue = (key: string) => trustMicro && !ownMetadataOnly ? micro.get(key) : undefined;
  const metaValue = (key: string) => !ownMetadataOnly&&(!exactArticle||exactOgIdentity) ? meta.get(key) : undefined;
  const brandValue = product?.brand ?? group?.brand ?? microValue("brand") ?? metaValue("product:brand") ?? property(/^(brand|merk|marque|marke|marca)$/) ?? skuFallback?.brand ?? asicsFallback?.brand;
  const brand = clean(record(brandValue)?.name ?? brandValue, 50) || (uniqlo ? "UNIQLO" : retailer?.ownBrand ? retailer.name : "");
  const colorText = list(product?.color ?? product?.colour ?? property(/^(colou?r|kleur(?:detail)?|couleur|farbe|colore|coloris)$/) ?? microValue("color") ?? metaValue("product:color") ?? metaValue("product:colour") ?? asicsFallback?.colorText).map(color => clean(record(color)?.name ?? color,150)).filter(Boolean).join(" ");
  const categoryText = list(product?.category ?? group?.category ?? microValue("category") ?? metaValue("product:category") ?? property(/^(category|categorie|kategorie|categoria|product type|producttype)$/)).map(category => clean(record(category)?.name ?? category)).join(" ");
  const patternText = clean(product?.pattern ?? property(/^(pattern|patroon|print|motif|muster|fantasia)$/) ?? microValue("pattern"));
  const explicitColors = inferColors(colorText);
  const selectedColors = inferColors(uniqloVariantColour(page, html));
  const titleColors = ownMetadataOnly && !clean(product?.name) ? [] : inferTitleColors(fullName);
  const unresolvedPumaSwatch=explicitPumaSwatch&&(product?selection.relation!=="exact":!(exactOgProduct||pathProduct));
  const unresolvedVariant = unresolvedPumaSwatch || !!product && selection.relation === "path" && hasMeaningfulProductVariant(page);
  // A proven product can have a descriptive colour-bearing slug even when its
  // shop uses ordinary HTML rather than the optional Shopify Ajax API.
  const slugPath = /\/products\/[a-z0-9][a-z0-9-]{0,180}\/?$/i.test(page.pathname);
  let slug = page.pathname.split("/").filter(Boolean).pop() ?? "";
  try { slug = decodeURIComponent(slug); } catch { /* Keep the original pathname. */ }
  const slugColors = !exactArticle&&!explicitRetailerVariant&&(productDetailPath(page) || (slugPath && !!product)) && !groups.length
    ? inferColors(slug.replace(/-/g," ")) : [];
  const colors = selectedColors.length ? selectedColors : selection.ambiguous || unresolvedVariant ? [] : explicitColors.length
    ? refineColors(explicitColors, titleColors, shopId) : titleColors.length ? titleColors : slugColors;
  const category = zalando?(zalandoCategoryHint(categoryText)??zalandoCategoryHint(fullName)):(provenCategory ?? inferCategory(fullName) ?? inferCategory(categoryText) ?? asicsFallback?.category);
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
  const extraViews=(!exactArticle||(cos||torfs||carhartt)&&selection.relation==="exact")&&!selection.ambiguous&&!unresolvedVariant&&(!hasVariantParameter&&!matchedVariant||variantSkuProven)
    ? sameArticleGallery(html,page,imageValues.length?imageValues:exactOgProduct&&!matchedVariant?images:[],variantSkuProven?selectedSku:undefined):[];
  const gallery = exactSku(page) || uniqlo ? [...galleryImageValues(html),...embedded.map(imageValue)].filter(value => {
    try {
      const link = new URL(value, page);
      // Do not collect arbitrary unrelated page images. For UNIQLO the
      // gallery must be a CDN asset of the exact product on the pasted URL.
      if (uniqlo) {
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
  const safeGallery=!selection.ambiguous&&!unresolvedVariant&&!matchedVariant&&!hasVariantParameter&&
    (!!product||exactOgProduct||((shopId==="jbc"||shopId==="as"||shopId==="selected"||shopId==="footlocker"||shopId==="mayerline"||shopId==="gant")&&pathProduct));
  const knownGallery=(link:URL)=>{
    if(shopId==="brooklyn")return !!brooklynPhotoSource(link,page);
    if(shopId==="pmelegend")return !!pmePhotoAsset(link,page);
    if(shopId==="scotchsoda")return !!scotchPhotoLabel(link,page);
    if(shopId==="jbc")return !!jbcPhotoAsset(link,page);
    if(shopId==="as")return !!asosPhotoAsset(link,page);
    if(shopId==="selected")return selectedPhotoAsset(link,page);
    if(shopId==="footlocker")return !!footLockerPhotoSource(link,page);
    if(shopId==="mayerline")return !!mayerlinePhotoSource(link,page);
    if(shopId==="gant")return !hasMeaningfulProductVariant(page)&&!!gantPhotoAsset(link,page);
    return false;
  };
  const exactGalleryObjects=safeGallery&&(shopId==="brooklyn"||shopId==="pmelegend"||shopId==="scotchsoda"||shopId==="jbc"||shopId==="as"||shopId==="selected"||shopId==="footlocker"||shopId==="mayerline"||shopId==="gant")?embeddedSkuGallery(html,page,knownGallery):[];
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
  const exactGallery=safeGallery&&(shopId==="brooklyn"||shopId==="pmelegend"||shopId==="scotchsoda"||shopId==="jbc"||shopId==="as"||shopId==="selected"||shopId==="footlocker"||shopId==="mayerline"||shopId==="gant")?[...galleryImageValues(html),...exactGalleryObjects.map(imageValue),...publishedPme].filter(value=>{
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
  const mangoGallery=shopId==="mango"&&!selection.ambiguous&&!unresolvedVariant&&!hasVariantParameter&&
    (product?selection.relation==="exact":exactOgIdentity&&pathProduct)?
    galleryImageValues(html).filter(value=>{try{return !!mangoPagePhotoAsset(new URL(value,page),page);}catch{return false;}}):[];
  const articleGallery=(lacoste||adidas||levis||diesel||nb)&&!selection.ambiguous&&!unresolvedVariant&&
    (product?selection.relation==="exact":exactOgIdentity&&pathProduct)?
    galleryImageValues(html).filter(value=>{try{return !!articleMediaAsset(new URL(value,page),page);}catch{return false;}}):[];
  const fredGallery=fred&&!selection.ambiguous&&!unresolvedVariant&&
    (product?selection.relation==="exact":exactOgIdentity&&pathProduct)?
    galleryImageValues(html).filter(value=>{try{return !!fredPerryPagePhotoAsset(new URL(value,page),page);}catch{return false;}}):[];
  const followupGallery=followup&&!selection.ambiguous&&!unresolvedVariant&&(!hasVariantParameter||northface&&!!northFaceArticle(page)||columbia&&!!columbiaSelection(page)?.colour||shopId==="hackett"&&!!hackettSelection(page)?.colour)&&
    (product?selection.relation==="exact":exactOgIdentity&&pathProduct)?
    galleryImageValues(html).filter(value=>{try{return !!followupPageAsset(new URL(value,page),page);}catch{return false;}}):[];
  const extraImageValues=[...extraViews.map(imageValue),...auditedMassimoGallery,...mangoGallery];
  // Opaque marketplace assets must be anchored in the selected product or exact OG metadata.
  // Responsive renditions of an accepted file can be added below; arbitrary galleries cannot.
  const possibleImages = exactArticle ? (selection.ambiguous?[]:product?[...imageValues,...(!matchedVariant&&exactOgIdentity?images:[]),...articleGallery,...fredGallery,...followupGallery,...((cos||torfs||carhartt)?extraViews.map(imageValue):[])]:exactOgIdentity?[...images,...articleGallery,...fredGallery,...followupGallery]:[]) : selection.ambiguous||unresolvedPumaSwatch ? [] : zaraVersion||explicitPumaSwatch ? (product?imageValues:images) : matchedVariant ? [...imageValues,...extraImageValues] : unresolvedVariant ? gallery :
    [...imageValues, ...(skuFallback?.images ?? []), ...(asicsFallback?.images??[]), ...gallery, ...extraImageValues, ...exactGallery, ...(trustMicro ? microImages : []), ...images];
  // ONLY's new CDN uses an opaque colour-folder identifier distinct from
  // the public product URL. Require an exact structured/OG anchor and one
  // colour folder before considering published same-file renditions.
  const onlyAnchors=shopId==="only"&&!selection.ambiguous&&!unresolvedVariant?
    onlyProvenPhotoKeys(product&&selection.relation==="exact"?imageValues:
      !candidates.length&&pathProduct&&productLinkRelation([meta.get("og:url")],page,ignoreParameter)==="exact"?images:[],page):new Set<string>();
  const rawImages=shopId==="only"?possibleImages.filter(value=>{
    try{const url=new URL(value,page);return url.hostname!=="images.only.com"||onlyAnchors.has(onlyPagePhotoAsset(url,page)?.key??"");}catch{return false;}
  }):possibleImages;
  const acceptedIdentities=new Set(rawImages.map(value=>candidateIdentity(value,page)).filter(Boolean));
  const responsive=galleryImageValues(html).filter(value=>{const key=candidateIdentity(value,page);return !!key&&acceptedIdentities.has(key);});
  const sizedImages=[...rawImages,...responsive];
  const imageUrls = rankProductImages(sizedImages, page, collectImageHints(page, sizedImages, [...imageObjects,...embedded,...extraViews,...exactGalleryObjects], html));
  return { name, brand, colors, category, pattern: inferPattern(patternText + " " + fullName), imageUrls };
}

// Shopify's documented, public storefront Product Ajax API. Only known Shopify
// retailer domains are enabled; never construct requests to arbitrary shops.
export function shopifyProductEndpoint(page: URL, retailer: string): URL | null {
  if (!shops[retailer]?.shopify || !retailerUrl(page.href, retailer)) return null;
  // The new Paprika storefront uses the Belgian domain. The legacy .com
  // host has not been verified to expose a Product Ajax endpoint.
  if(retailer==="paprika"&&!["paprika-shopping.be","www.paprika-shopping.be"].includes(page.hostname))return null;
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

export function parseShopifyProduct(value: unknown, page: URL) {
  const product = record(value);
  if (!product || !/^\d+$/.test(String(product.id ?? "")) || typeof product.handle !== "string" ||
    !page.pathname.replace(/\/$/, "").endsWith("/products/" + product.handle)) return null;
  const title = clean(product.title, 300);
  if (!title) return null;
  const type = clean(product.type);
  const category = inferCategory(type) ?? inferCategory(title);
  if (isNonClothing(title, category)) return null;
  const completeVariantList=completeShopifyVariantList(product.variants);
  const variants = list(product.variants).slice(0, 250).map(record).filter((entry): entry is RecordValue => !!entry);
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
    (variantId===null||String(entry.id)===variantId)&&
    (requestedSku===null||typeof entry.sku==="string"&&entry.sku.trim().toUpperCase()===requestedSku.trim().toUpperCase())&&
    (!colorSelectors.length||!!variantColor(entry)&&colorLabel(variantColor(entry)!)===colorLabel(colorSelectors[0][1]))
  ): [];
  // A name-based selector may identify several sizes. Accept them only if
  // they establish one exact published colour label; similar inferred hex
  // values (or repeated/conflicting variant IDs) are not equivalent.
  const matchedLabels=new Set(matchingVariants.map(entry=>normalize(variantColor(entry)??"").trim()));
  const uniqueVariantId=variantId===null||variants.filter(entry=>String(entry.id)===variantId).length===1;
  const explicitVariant=completeVariantList&&uniqueVariantId&&(matchingVariants.length===1||
    variantId===null&&matchingVariants.length>1&&matchedLabels.size===1&&!matchedLabels.has(""))
    ? matchingVariants.find(entry=>!!imageValue(entry.featured_image))??matchingVariants[0]:undefined;
  const unknownVariant=hasSelection&&!explicitVariant;
  // A bare Dstrezzed URL displays its explicitly published primary colour.
  // Infer metadata only when the primary photo identifies one unique named
  // colour among the featured variant images. Other stores retain the
  // existing ambiguous-variant behaviour.
  const defaultFamily=shopId==="dstrezzed"&&!hasSelection?dstrezzedGalleryFamily(primary,page):null;
  const defaults=defaultFamily?variants.filter(entry=>dstrezzedGalleryFamily(imageValue(entry.featured_image),page)===defaultFamily):[];
  const defaultColors=new Set(defaults.map(variantColor).map(normalize));
  const variant=explicitVariant??(defaults.length&&defaultColors.size===1&&!defaultColors.has("")?defaults[0]:undefined);
  const selectedColor = variantColor(variant);
  const titleColors = inferTitleColors(title);
  const galleryScope=shopifyGalleryScope({completeVariantList,hasSelection,resolvedSelection:!!explicitVariant,
    selectedColor:selectedColor??"",declaredColorCount:colorValues.length,hasColorOption:!!colorOption,
    everyVariantHasColor:variants.every(entry=>!!variantColor(entry))});
  const colors = galleryScope==="none" ? [] : selectedColor ? inferColors(selectedColor) :
    hasSelection||colorValues.length > 1 ? [] : colorValues.length === 1 ? inferColors(colorValues[0]) :
      titleColors.length ? titleColors : inferColors(product.handle.replace(/-/g, " "));
  const variantImage = imageValue(variant?.featured_image);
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
  const allowedVariantIds=new Set((selectedColor?sameColorVariants:variant?[variant]:[]).map(entry=>String(entry.id)));
  const selectedPhotoKey=explicitVariant&&!selectedColor&&shopifySizeOnlyOption(product.options)&&
    variants.every(entry=>!!clean(list(entry.options)[0]??entry.option1))
    ?candidateIdentity(variantImage,page):null;
  const sharedSizeIds=new Set(selectedPhotoKey?variants.filter(entry=>
    candidateIdentity(imageValue(entry.featured_image),page)===selectedPhotoKey).map(entry=>String(entry.id)):[]);
  const allowsVariantForPhoto=(id:string,key:string|null)=>
    allowedVariantIds.has(id)||!!selectedPhotoKey&&key===selectedPhotoKey&&sharedSizeIds.has(id);
  const associations=new Map<string,{url:string;ids:Set<string>;valid:boolean}>();
  for(const entry of [...imageObjects,...mediaObjects]){
    const object=record(entry),ids=object?.variant_ids??object?.variantIds;
    if(!Array.isArray(ids)||!ids.length)continue;
    const url=imageValue(entry),key=candidateIdentity(url,page);
    if(!key)continue;
    const prior=associations.get(key)??{url,ids:new Set<string>(),valid:true};
    for(const id of ids){
      if((typeof id!=="number"&&typeof id!=="string")||!/^\d+$/.test(String(id)))prior.valid=false;
      else prior.ids.add(String(id));
    }
    associations.set(key,prior);
  }
  const otherImages=new Set(variants.flatMap(entry=>{
    const key=candidateIdentity(imageValue(entry.featured_image),page);
    return key&&!allowsVariantForPhoto(String(entry.id),key)?[key]:[];
  }));
  const associatedViews=[...associations.entries()].filter(([key,entry])=>entry.valid&&entry.ids.size>0&&!otherImages.has(key)&&[...entry.ids].every(id=>allowsVariantForPhoto(id,key))).map(([,entry])=>entry.url);
  const productImages = [primary, ...imageObjects.map(imageValue), ...mediaObjects.map(imageValue)];
  const selectedFamily=shopId==="dstrezzed"&&galleryScope!=="none"&&(!hasSelection||!!selectedColor)?dstrezzedGalleryFamily(!hasSelection?primary:variantImage,page):null;
  // Do not admit an explicitly contradictory colour or variant association,
  // even when a filename appears to match the selected article family.
  const familyConflict=!!selectedFamily&&(selectedColor?
    variants.some(entry=>variantColor(entry)&&normalize(variantColor(entry))!==normalize(selectedColor)&&dstrezzedGalleryFamily(imageValue(entry.featured_image),page)===selectedFamily):
    defaultColors.size>1);
  const exactFamilyViews=selectedFamily&&!familyConflict?productImages.filter(value=>{
    if(dstrezzedGalleryFamily(value,page)!==selectedFamily)return false;
    const key=candidateIdentity(value,page);
    const association=key?associations.get(key):undefined;
    return !association||(association.valid&&allowedVariantIds.size>0&&[...association.ids].every(id=>allowedVariantIds.has(id)));
  }):[];
  // Even a featured variant image is not evidence when the same file is
  // explicitly assigned to another colour or to contradictory variant IDs.
  const matchesSelectedPhoto=(value:string)=>{
    const key=candidateIdentity(value,page);
    const association=key?associations.get(key):undefined;
    return !!key&&!otherImages.has(key)&&(!association||association.valid&&allowedVariantIds.size>0&&[...association.ids].every(id=>allowsVariantForPhoto(id,key)));
  };
  const provenVariantViews=[variantImage,...sameColorImages.map(imageValue)].filter(matchesSelectedPhoto);
  const sharedViews=[variantImage,...productImages];
  // Even a declared single-colour parent must not override an explicit
  // association with an unknown or incompatible variant ID.
  const rawImages = galleryScope==="none" ? [] : galleryScope==="proven"
    ? [...provenVariantViews,...associatedViews,...exactFamilyViews]
    : hasSelection ? sharedViews.filter(matchesSelectedPhoto) : sharedViews;
  const imageUrls = rankProductImages(rawImages, page, collectImageHints(page, rawImages, [
    ...imageObjects, ...mediaObjects, ...sameColorImages, variant?.featured_image,
  ]));
  return {
    name: title.slice(0, 70), brand: clean(product.vendor, 50) || (shops[retailerUrl(page.href)?.retailer ?? ""]?.ownBrand ? shops[retailerUrl(page.href)!.retailer].name : ""), colors,
    category,
    pattern: inferPattern(title + " " + type), imageUrls,
  };
}
