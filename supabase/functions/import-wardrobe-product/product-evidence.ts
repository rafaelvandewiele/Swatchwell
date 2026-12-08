// Pure helpers: no network requests and no retailer-script execution.
export type ProductLinkRelation = "exact" | "path" | "unrelated" | "unknown";

export const isProductVariantParameter = (key: string) =>
  /^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key);

function relevantQuery(url: URL, ignoreParameter: (key: string) => boolean): string {
  const params = new URLSearchParams(url.search);
  for (const key of [...params.keys()]) {
    if (/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key) || ignoreParameter(key)) params.delete(key);
  }
  params.sort();
  return params.toString();
}

// A retailer may publish a www/non-www canonical URL. Never equate different
// retailer domains, paths, or colour-variant query parameters.
export function productLinkRelation(
  links: readonly unknown[], page: URL, ignoreParameter: (key: string) => boolean = () => false,
): ProductLinkRelation {
  let hasLink = false;
  let samePath = false;
  const host = (url: URL) => url.hostname.replace(/^www\./, "");
  const path = (url: URL) => url.pathname.replace(/\/$/, "");
  const query = relevantQuery(page, ignoreParameter);
  for (const raw of links) {
    if (typeof raw !== "string" || !raw.trim() || raw.trim().startsWith("#")) continue;
    hasLink = true;
    try {
      const link = new URL(raw, page);
      if (link.protocol !== "https:" || link.username || link.password || link.port ||
          host(link) !== host(page) || path(link) !== path(page)) continue;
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
    if (source.protocol !== "https:" || source.username || source.password || source.port) return null;
    for (const key of [...source.searchParams.keys()]) if (!isProductVariantParameter(key)) source.searchParams.delete(key);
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
    const keys=[...url.searchParams.keys()];
    const selectors=new Set<string>();
    for(const key of keys){
      if(/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)){
        url.searchParams.delete(key);continue;
      }
      const normalizedKey=key.toLowerCase();
      if(selectors.has(normalizedKey))return null;
      selectors.add(normalizedKey);
      if(!/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)||
         url.searchParams.getAll(key).length!==1||
         !/^[a-z0-9._ -]{1,100}$/i.test(url.searchParams.get(key)??""))return null;
    }
    url.hash="";
    return url.href;
  }catch{return null;}
}
