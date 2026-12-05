// Pure product parsing and URL policy. Never execute scripts from retailer pages.
import { retailers as shops } from "./retailers.ts";

export function retailerUrl(value: string, retailer?: string, image = false): { url: URL; retailer: string } | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    const shop = Object.entries(shops).find(([name, entry]) =>
      (!retailer || name === retailer) &&
      (entry.pages.includes(url.hostname) || (image && entry.images.includes(url.hostname))),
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
  const queue = list(value);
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
  ["navy(?: blue)?|marine(?:blauw|blau)?|bleu marine|donkerblauw|dunkelblau|midnight blue|blu navy|blu notte|azul marino", "#172D50"],
  ["light blue|sky blue|polar blue|lichtblauw|hemelsblauw|hellblau|bleu clair|bleu ciel|celeste|azzurro chiaro|azul claro", "#A9C9E9"],
  ["petroleumblauw|eendenblauw|petrol(?: blue)?|bleu petrole|petrolblau", "#285E6B"],
  ["mid blue|medium blue|middenblauw|mittelblau", "#608DBF"],
  ["dark green|donkergroen|dunkelgrun|vert fonce|forest green|verde scuro|verde oscuro", "#244A36"],
  ["olive(?: green)?|olijf(?:groen)?|oliv(?:grun)?|vert olive|khaki|kaki|verde oliva", "#687348"],
  ["light brown|lichtbruin|hellbraun|marron clair", "#AD8664"],
  ["dark brown|donkerbruin|dunkelbraun|marron fonce", "#4D372A"],
  ["ochre|oker|ocker|ocre", "#C19A35"],
  ["light grey|light gray|lichtgrijs|hellgrau|gris clair", "#C7C9CC"],
  ["dark grey|dark gray|charcoal|donkergrijs|dunkelgrau|gris fonce|anthracite|antraciet", "#45474D"],
  ["off[- ]white|ecru|ivory|ivoor|el fenbein|elfenbein|cream|creme|broken white|gebroken wit|panna|avorio|marfil|eggnog", "#F2EBDD"],
  ["burgundy|bordeaux|wine red|wijnrood|weinrot", "#762C41"],
  ["light pink|lichtroze|hellrosa|rose clair|frosted rose", "#F1C5D1"],
  ["beige|sand|zand|sable|tan", "#C8B394"],
  ["camel|cognac|cammello", "#B17A48"],
  ["white|wit|weiss|blanc(?:he)?s?|bianc[oa]|blanc[oa]", "#FFFFFF"],
  ["black|zwart|schwarz|noir(?:e)?s?|ner[oa]|negr[oa]", "#171717"],
  ["grey|gray|grijs|grau|gris|grigi[oa]", "#8B8D91"],
  ["blue|blauw|blau|bleu(?:e)?s?|blu|azzurr[oa]|azul", "#416A9B"],
  ["green|groen|grun|vert(?:e)?s?|verde", "#477653"],
  ["brown|bruin|braun|marron|brun|marrone|moro|tabacco", "#79573E"],
  ["red|rood|rot|rouge|ross[oa]|roj[oa]", "#B43A3C"],
  ["pink|roze|rosa|rose", "#DB87A8"],
  ["purple|paars|violett|violet|lila", "#805C99"],
  ["yellow|geel|gelb|jaune|giall[oa]|amarill[oa]", "#E1BC53"],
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
    ["sweaters?|sweatshirts?|hoodies?|pullovers?|jumpers?|cardigans?|knitwear|rollneck|turtleneck|(?:baby|kinder)?trui(?:en)?|vest(?:en)?|pulls?|strick|strickjacke|gilets?|maglion[ei]|maglia|maglieria|felp[ae]|sudaderas?|jerseys?", "Sweaters"],
    ["trousers?|pants|chinos?|jeans|shorts|broek(?:en)?|pantalons?|pantaloni|pantalones|hose[n]?|bermudas?", "Trousers"],
    ["blazers?|jackets?|coats?|overcoats?|parkas?|jas(?:sen)?|mantels?|vestes?|manteaux?|jacken?|sakko|surchemises?|overshirts?|giacch[ae]|giubbott[oi]|cappott[oi]|chaquetas?|abrigos?", "Outerwear"],
    ["sneakers?|shoes?|loafers?|boots?|trainers?|schoenen|chaussures|schuhe|stiefel|scarpe|mocassini|zapatos|zapatillas|sandal(?:en|s)?", "Shoes"],
    ["ties?|scarves|scarf|belts?|hats?|caps?|bags?|accessories|stropdas|sjaal|riem|cravate|echarpe|ceinture|gurtel|cravatt[ae]|cintur[ae]|borse|cinturon", "Accessories"],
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
function productDetailPath(page: URL): boolean {
  const shop = retailerUrl(page.href)?.retailer;
  const path = page.pathname;
  if (shop === "tyrwhitt") return /\/[a-z]{3}\d{4}[a-z0-9]{3}\.html$/i.test(path);
  if (shop === "massimo") return /-l\d{7,10}\/?$/i.test(path);
  if (shop === "zara") return /-p\d{6,10}\.html$/i.test(path);
  if (shop === "hm") return /\/productpage\.\d+\.html$/i.test(path);
  if (shop === "uniqlo") return /\/products\/E\d{5,}/i.test(path);
  if (shop === "suitsupply") return /\/[a-z]\d{3,8}[a-z0-9]*\.html$/i.test(path);
  if (shop === "boggi") return /-BO\d{2}[A-Z]\d{4}(?:[A-Z0-9]+)?\.html$/i.test(path);
  if (shop === "jackjones" || shop === "selected" || ["only","veromoda","nameit","pieces","vila"].includes(shop ?? "")) return /\/product\/\d{7,10}(?:_[a-z0-9_]+)?\/[a-z0-9-]+\/?$/i.test(path);
  if (shop === "brooklyn") return /-\d{8,12}-\d{2,8}\/?$/i.test(path);
  if (shop === "e5") return /-\d{6,9}\/?$/i.test(path);
  if (shop === "carharttwip") return /\/(?:[a-z]{2}-[a-z]{2}\/)?p\/[a-z0-9-]+-\d+\/?$/i.test(path);
  if (shop === "pmelegend") return /-[a-z]{3}\d{6,9}-\d{3,6}\/?$/i.test(path);
  if (shop === "zalando") return /-[a-z0-9]{9}-[a-z0-9]{3}\.html$/i.test(path);
  return !!shop && !!shopifyProductEndpoint(page, shop);
}

// Compare the image's filename, not the surrounding product/CDN directory.
// A path containing "product" must never make a collar/detail photo rank higher.
function imageFilename(url: URL): string {
  const name = url.pathname.split("/").pop() ?? "";
  try { return decodeURIComponent(name).toLowerCase(); } catch { return name.toLowerCase(); }
}
function imageViewScore(url: URL, sku?: string): number {
  const filename = imageFilename(url);
  const stem = filename.replace(/\.[a-z0-9]+$/i, "");
  const tokens = (sku ? stem.slice(sku.length) : stem).split(/[^a-z0-9]+/);
  const has = (...words: string[]) => words.some(word => tokens.includes(word));
  if (has("swatch", "chip", "placeholder", "icon", "banner", "spinner", "loading", "sizeguide", "thumbnail", "thumb")) return -100;
  if (has("detail", "details", "closeup", "macro", "feature", "features", "zoom")) return -100;
  if (sku && has("collar", "cuff", "fabric", "texture", "logo")) return -100;
  if (!sku && /(?:^|[_-])(?:logo|swatch|collar|cuff|fabric|texture)(?:[_-]\d+)?$/.test(stem)) return -100;
  // A shirt styled under a jacket or with a tie isn't a clear wardrobe photo.
  if (has("model") && has("suit", "tie", "styled", "lifestyle")) return -100;
  if (has("flat", "flatlay", "packshot", "ghost", "cutout", "isolated", "laydown")) return 60;
  if (has("front", "face")) return has("model") ? 25 : 45;
  if (has("folded")) return 12;
  if (has("back", "rear", "side")) return -10;
  if (has("model", "lifestyle")) return -5;
  return 0;
}
function imageResolution(url: URL): number {
  const width = Number(url.searchParams.get("sw") ?? url.searchParams.get("width") ?? url.searchParams.get("w") ?? 0);
  const height = Number(url.searchParams.get("sh") ?? url.searchParams.get("height") ?? url.searchParams.get("h") ?? 0);
  return Math.max(Number.isFinite(width) ? width : 0, Number.isFinite(height) ? height : 0);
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

function rankProductImages(raw: string[], page: URL): string[] {
  const retailer = retailerUrl(page.href)?.retailer;
  if (!retailer) return [];
  const sku = exactSku(page);
  const uniqloId = retailer === "uniqlo" ? page.pathname.match(/\/products\/E(\d{5,})/i)?.[1] : undefined;
  const requestedCode = uniqloId ? page.searchParams.get("colorDisplayCode") : null;
  const uniqloCode = requestedCode && /^\d{2}$/.test(requestedCode) ? requestedCode : null;
  const candidates: { url: URL; score: number; resolution: number; index: number }[] = [];
  for (const [index, value] of raw.entries()) {
    if (!value) continue;
    try {
      const url = new URL(value, page);
      const allowed = retailerUrl(url.href, retailer, true);
      if (!allowed) continue;
      if (sku && !skuMatchesImage(allowed.url, sku)) continue;
      const score = imageViewScore(allowed.url, sku);
      if (score <= -100) continue;
      // On UNIQLO's public image CDN, colour-specific "goods_XX" assets
      // must match the selected colour, rather than a default variant.
      const filename = imageFilename(allowed.url);
      const colour = retailer === "uniqlo" && allowed.url.hostname === "image.uniqlo.com"
        ? filename.match(/(?:^|[a-z])goods_(\d{2})(?=[_.-]|$)/i)?.[1] : undefined;
      const assetId = retailer === "uniqlo" ? allowed.url.pathname.match(/\/imagesgoods\/(\d{5,})\//i)?.[1] : undefined;
      if (uniqloId && assetId && uniqloId !== assetId) continue;
      if (uniqloCode && colour && colour !== uniqloCode) continue;
      // The product-specific CDN image "goods_CC_ID.jpg" is the primary
      // full garment view. Colour chips and gallery detail assets are not.
      const primaryUniqlo = retailer === "uniqlo" && !!colour && /goods_\d{2}_\d{5,}\.(?:jpg|jpeg|png|webp)$/i.test(filename);
      candidates.push({url: allowed.url, score: score + (uniqloCode && colour === uniqloCode ? 80 : 0) + (primaryUniqlo ? 50 : 0), resolution: imageResolution(allowed.url), index});
    } catch { /* Invalid image URL. */ }
  }
  // Prefer proven colour-specific photos to generic OG/model photos.
  const ranked = candidates.sort((a,b) => b.score - a.score || a.index - b.index);
  const unique = new Map<string, typeof ranked[number]>();
  for (const entry of ranked) {
    // SKU galleries can publish the same file with several sizing URLs.
    const key = sku ? imageFilename(entry.url) : entry.url.origin + entry.url.pathname;
    const previous = unique.get(key);
    if (!previous) unique.set(key, entry);
    else if (entry.resolution > previous.resolution && entry.resolution <= 1600) unique.set(key, entry);
  }
  return [...unique.values()].slice(0, 8).map(entry => entry.url.href);
}

function galleryImageValues(html: string): string[] {
  const values: string[] = [];
  for (const match of html.matchAll(/<(?:img|source|meta|link|a)\b[^>]*>/gi)) {
    const attr = attributes(match[0]);
    for (const key of ["src","data-src","data-lazy-src","data-original","data-zoom-image","data-large-image","data-hires","href","content"]) {
      if (attr[key]) values.push(attr[key]);
    }
    for (const key of ["srcset","data-srcset"]) {
      if (attr[key]) for (const entry of attr[key].split(",")) {
        const value = entry.trim().split(/\s+/)[0];
        if (value) values.push(value);
      }
    }
  }
  return values;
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
  const images = rankProductImages(galleryImageValues(html).filter(value => {
    try {
      const url = new URL(value, page);
      return /\.(?:jpe?g|png|webp)$/i.test(url.pathname);
    } catch { return false; }
  }), page);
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

export function parseProduct(html: string, page: URL) {
  const candidates: RecordValue[] = [];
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
    candidates.push(...products(parseLinkedData(match[2])));
  }
  function samePage(value: unknown) {
    try {
      if (typeof value !== "string") return false;
      const link = new URL(value, page);
      const relevant = (url: URL) => {
        const params = new URLSearchParams(url.search);
        for (const key of [...params.keys()]) {
          if (/^(utm_|gclid$|fbclid$|msclkid$)/i.test(key)) params.delete(key);
          else if (retailerUrl(page.href)?.retailer === "tyrwhitt" && /^(?:sourceCode|pf|dwvar_[a-z0-9]+_(?:collarSize|cuffType|sleeveLength|variation-fit))$/i.test(key)) params.delete(key);
        }
        params.sort();
        return params.toString();
      };
      return link.protocol === "https:" && link.hostname === page.hostname && link.pathname.replace(/\/$/, "") === page.pathname.replace(/\/$/, "") && relevant(link) === relevant(page);
    } catch { return false; }
  }
  // Prefer an explicitly matching variant, otherwise never pick a random variant from a group.
  const variants = candidates.flatMap((candidate) => hasType(candidate, "ProductGroup") ? list(candidate.hasVariant).map(record).filter((entry): entry is RecordValue => !!entry && hasType(entry, "Product")) : []);
  const direct = candidates.filter((candidate) => hasType(candidate, "Product"));
  const groups = candidates.filter((candidate) => hasType(candidate, "ProductGroup"));
  const product = [...variants, ...direct, ...groups].find((candidate) => samePage(candidate.url))
    ?? (direct.length === 1 ? direct[0] : undefined)
    ?? (groups.length === 1 ? groups[0] : undefined);
  // A list of products is not a single product page.
  const skuFallback = skuProductFallback(html, page);
  if (!product && candidates.length > 1 && !skuFallback) return null;
  const ogTitle = clean(meta.get("og:title"), 300);
  const ogProduct = /^product(?:[.:][a-z]+)?$/i.test(meta.get("og:type") ?? "") || meta.has("product:price:amount") || meta.has("product:retailer_item_id");
  const pathProduct = productDetailPath(page) && !!inferCategory(ogTitle) && images.some(Boolean);
  const isProduct = !!product || ogProduct || (productScopes === 1 && (micro.has("name") || !!ogTitle)) || pathProduct || !!skuFallback;
  if (!isProduct) return null;
  const uniqlo = retailerUrl(page.href)?.retailer === "uniqlo";
  const rawName = clean(product?.name ?? micro.get("name") ?? (ogTitle || skuFallback?.title), 300);
  const fullName = uniqlo ? rawName.replace(/\s*\|\s*UNIQLO(?:\s+[A-Z]{2})?$/i, "").trim() : rawName;
  const name = fullName.slice(0, 70);
  if (!name) return null;
  const group = candidates.find((candidate) => hasType(candidate, "ProductGroup"));
  const retailer = shops[retailerUrl(page.href)?.retailer ?? ""];
  const props = list(product?.additionalProperty).map(record).filter((entry): entry is RecordValue => !!entry);
  const property = (names: RegExp) => props.find(entry => names.test(normalize(clean(entry.name ?? entry.propertyID))))?.value;
  const brandValue = product?.brand ?? group?.brand ?? micro.get("brand") ?? meta.get("product:brand") ?? property(/^(brand|merk|marque|marke|marca)$/) ?? skuFallback?.brand;
  const brand = clean(record(brandValue)?.name ?? brandValue, 50) || (uniqlo ? "UNIQLO" : retailer?.ownBrand ? retailer.name : "");
  const colorText = list(product?.color ?? product?.colour ?? micro.get("color") ?? meta.get("product:color") ?? meta.get("product:colour") ?? property(/^(colou?r|kleur(?:detail)?|couleur|farbe|colore|coloris)$/)).map((color) => clean(record(color)?.name ?? color, 150)).filter(Boolean).join(" ");
  const categoryText = list(product?.category ?? group?.category ?? micro.get("category") ?? meta.get("product:category") ?? property(/^(category|categorie|kategorie|categoria|product type|producttype)$/)).map((category) => clean(record(category)?.name ?? category)).join(" ");
  const patternText = clean(product?.pattern ?? micro.get("pattern") ?? property(/^(pattern|patroon|print|motif|muster|fantasia)$/));
  const explicitColors = inferColors(colorText);
  const selectedColors = inferColors(uniqloVariantColour(page, html));
  const shopId = retailerUrl(page.href)?.retailer;
  const titleColors = inferColors(fullName);
  // A product-specific URL can carry a colour omitted from the metadata, e.g.
  // PME Legend's descriptive slug. Do not guess from generic listing URLs.
  const slugColors = productDetailPath(page) && !variants.length && !groups.length
    ? inferColors(page.pathname.split("/").pop()!.replace(/-/g," ")) : [];
  const colors = selectedColors.length ? selectedColors : explicitColors.length
    ? refineColors(explicitColors, titleColors, shopId) : titleColors.length ? titleColors : slugColors;
  const category = inferCategory(fullName) ?? inferCategory(categoryText);
  if (isNonClothing(fullName, category)) return null;
  const imageValues = list(product?.image).map((image) => {
    const entry = record(image);
    return clean(entry?.contentUrl ?? entry?.url ?? image, 2048);
  });
  // A selected structured variant may not use a parent product's OG image.
  const matchedVariant = !!product && variants.includes(product);
  const ambiguousGroup = !!product && hasType(product, "ProductGroup") && list(product.hasVariant).length > 1;
  const gallery = exactSku(page) || uniqlo ? galleryImageValues(html).filter(value => {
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
  const rawImages = ambiguousGroup ? [] : matchedVariant ? imageValues :
    [...imageValues, ...(skuFallback?.images ?? []), ...gallery, ...microImages, ...images];
  const imageUrls = rankProductImages(rawImages, page);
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

export function parseShopifyProduct(value: unknown, page: URL) {
  const product = record(value);
  if (!product || !/^\d+$/.test(String(product.id ?? "")) || typeof product.handle !== "string" ||
    !page.pathname.replace(/\/$/, "").endsWith("/products/" + product.handle)) return null;
  const title = clean(product.title, 300);
  if (!title) return null;
  const type = clean(product.type);
  const category = inferCategory(type) ?? inferCategory(title);
  if (isNonClothing(title, category)) return null;
  const variants = list(product.variants).slice(0, 250).map(record).filter((entry): entry is RecordValue => !!entry);
  const variantId = page.searchParams.get("variant");
  const variant = variantId ? variants.find(entry => String(entry.id) === variantId) : undefined;
  const options = list(product.options).map(record).filter((entry): entry is RecordValue => !!entry);
  const colorOption = options.find(option => /^(?:colou?r|kleur|couleur|farbe|colore|coloris)$/i.test(clean(option.name)));
  const index = Number(colorOption?.position ?? (colorOption ? options.indexOf(colorOption) + 1 : 0));
  const colorValues = colorOption ? [...new Set(list(colorOption.values).map(value => clean(value)).filter(Boolean))] : [];
  const selectedColor = variant && index >= 1 && index <= 3 ? clean(list(variant.options)[index - 1] ?? variant["option" + index]) : "";
  const ambiguousColor = colorValues.length > 1 && !selectedColor;
  const explicit = ambiguousColor ? [] : inferColors(selectedColor || (colorValues.length === 1 ? colorValues[0] : title));
  const colors = explicit.length ? explicit : colorValues.length > 1 ? [] : inferColors(product.handle.replace(/-/g, " "));
  const featured = record(variant?.featured_image);
  const variantImage = clean(featured?.src ?? featured?.url ?? variant?.featured_image, 2048);
  const primary = clean(product.featured_image, 2048);
  const ambiguous = colorValues.length > 1 || (variantId !== null && !variant);
  const productImages = [primary, ...list(product.images).map(image => clean(record(image)?.src ?? image, 2048))];
  const rawImages = ambiguous ? (variantImage ? [variantImage] : []) : [variantImage, ...productImages];
  const imageUrls = rankProductImages(rawImages, page);
  return {
    name: title.slice(0, 70), brand: clean(product.vendor, 50) || (shops[retailerUrl(page.href)?.retailer ?? ""]?.ownBrand ? shops[retailerUrl(page.href)!.retailer].name : ""), colors,
    category,
    pattern: inferPattern(title + " " + type), imageUrls,
  };
}
