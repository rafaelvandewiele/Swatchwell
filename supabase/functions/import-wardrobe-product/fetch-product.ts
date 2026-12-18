import { parseProduct, parseShopifyProduct, retailerUrl, shopifyProductEndpoint, isProductPhotoResponse, scotchPhotoGalleryEndpoint, needsScotchPhotoGallery, isScotchStudioPhoto } from "./product.ts";
import { productSourceUrl, productLinkRelation } from "./product-evidence.ts";
import { reviewedRetailerAccess, RetailerRightsError, responseReservesRights, pageReservesRights, type RetailerAccess } from "./rights-policy.ts";
import { inspectRasterImage, isFullSizeProductPhoto } from "./image-quality.ts";

type PhotoStatus = "imported" | "not_requested" | "restricted" | "not_found" | "quality_rejected" | "unavailable" | "timed_out";
import { asicsArticle, knownIndependentListing, independentSearchUrl, uniqueIndependentListing, matchesAsicsArticle } from "./asics-independent.ts";

export async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) throw new Error("Missing body");
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body.cancel();
    throw new Error("Response too large");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Response too large");
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

// HTML can exceed the existing response budget even if the complete product
// metadata is in its head. Read at most the same number of bytes, cancel the
// rest, and require explicit product identity when parsing a truncated page.
export async function readBoundedPrefix(response: Response, maxBytes: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!response.body) throw new Error("Missing body");
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error("Invalid byte limit");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const take = Math.min(value.byteLength, maxBytes - size);
      if (take) chunks.push(take === value.byteLength ? value : value.slice(0,take));
      size += take;
      if (size >= maxBytes) { truncated = true; break; }
    }
  } finally { await reader.cancel().catch(() => undefined); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  return { bytes, truncated };
}

export class RetailerHttpError extends Error {
  constructor(public readonly status: number) { super("Retailer unavailable"); }
}

class ProductPhotoIdentityError extends Error {}

// Fixed HTTPS retailer/CDN allowlists and checked redirect hops prevent arbitrary URL fetching.
// No cookies, user tokens or API keys are forwarded to external sites.
export async function getRetailerResponse(url: URL, retailer: string, image: boolean, signal: AbortSignal, fetcher: typeof fetch, accept?: string, access: RetailerAccess = reviewedRetailerAccess, photoPage?:URL) {
  let next = url;
  for (let hop = 0; hop <= 3; hop++) {
    if (!retailerUrl(next.href, retailer, image)) throw new Error("Unsupported host");
    if (!access(retailer,next,image?"wardrobe-photo":"product-metadata")) throw new RetailerRightsError();
    // A broad reviewed route must not make a redirect to another article
    // or colour variant acceptable. Permit canonical same-resource redirects.
    if(!image&&hop>0&&productLinkRelation([next.href],url)!=="exact")throw new ProductImportError("not_a_product");
    // The final-response check alone would already have requested an unrelated
    // article or view. Prove every image hop against the original candidate.
    if(image&&hop>0&&photoPage&&!isProductPhotoResponse(next,photoPage,url))throw new ProductPhotoIdentityError();
    const response = await fetcher(next.href, {
      redirect: "manual", credentials:"omit",referrerPolicy:"no-referrer",signal,
      headers: { Accept: accept ?? (image ? "image/jpeg,image/png,image/webp" : "text/html,application/xhtml+xml") },
    });
    if(responseReservesRights(response.headers,image)){
      await response.body?.cancel();
      throw new RetailerRightsError();
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new Error("Invalid redirect");
      next = new URL(location, next);
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new RetailerHttpError(response.status);
    }
    return { response, url: next };
  }
  throw new Error("Too many redirects");
}

function base64(bytes: Uint8Array): string {
  let value = "";
  for (let i = 0; i < bytes.length; i += 8192) value += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(value);
}


export class ProductImportError extends Error {
  readonly code: "not_a_product";
  constructor(code: "not_a_product") { super(code); this.code = code; }
}

export async function fetchRetailerProduct(target: { url: URL; retailer: string }, fetcher: typeof fetch = fetch, access:RetailerAccess=reviewedRetailerAccess,options:{includePhoto?:boolean; signal?:AbortSignal; expectedAsicsArticle?:string}={}) {
  if(!access(target.retailer,target.url,"product-metadata"))throw new RetailerRightsError();
  const signal = options.signal ?? AbortSignal.timeout(14000);
  let pageUrl = target.url;
  let product: ReturnType<typeof parseProduct> = null;
  let photoAllowed=options.includePhoto!==false;
  let photoStatus:PhotoStatus=photoAllowed?"not_found":"not_requested";
  const restrictPhoto=()=>{photoAllowed=false;if(photoStatus!=="not_requested")photoStatus="restricted";};
  const proposedEndpoint = shopifyProductEndpoint(target.url, target.retailer);
  const endpoint=proposedEndpoint&&access(target.retailer,proposedEndpoint,"product-metadata")?proposedEndpoint:null;
  if(options.expectedAsicsArticle&&(!endpoint||target.retailer!=="notre"))throw new ProductImportError("not_a_product");
  if (endpoint) {
    // Some official shops expose HTML product pages but not the optional
    // Ajax endpoint. Fall back only if the endpoint is explicitly absent.
    // Never retry access-denied or rate-limited requests using another route.
    const data = await getRetailerResponse(endpoint, target.retailer, false, signal, fetcher, "application/json",access).catch(error => {
      if (error instanceof RetailerHttpError && [404,405,415].includes(error.status)) return null;
      throw error;
    });
    if (data) {
    if(responseReservesRights(data.response.headers,true))restrictPhoto();
    const contentType = data.response.headers.get("content-type") ?? "";
    // Shopify's documented .js endpoint sometimes serves strict JSON with
    // a JavaScript MIME type. Parse as JSON only; never execute the response.
    if (!/^(?:application\/(?:json|javascript|x-javascript)|text\/(?:javascript|json))(?:;|$)/i.test(contentType)) {
      await data.response.body?.cancel();
      throw new ProductImportError("not_a_product");
    }
    const value = JSON.parse(new TextDecoder().decode(await readBounded(data.response, 1_500_000)));
    if(options.expectedAsicsArticle&&!matchesAsicsArticle(value,options.expectedAsicsArticle))throw new ProductImportError("not_a_product");
    product = parseShopifyProduct(value, target.url);
    if (!product||options.expectedAsicsArticle&&product.category!=="Shoes") throw new ProductImportError("not_a_product");
    }
  }
  if(options.expectedAsicsArticle&&!product)throw new ProductImportError("not_a_product");
  if (!product) {
    const page = await getRetailerResponse(target.url, target.retailer, false, signal, fetcher,undefined,access);
    pageUrl = page.url;
    if(responseReservesRights(page.response.headers,true))restrictPhoto();
    const type = page.response.headers.get("content-type") ?? "";
    if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type)) {
      await page.response.body?.cancel();
      throw new ProductImportError("not_a_product");
    }
    const { bytes, truncated } = await readBoundedPrefix(page.response, 2_500_000);
    const html=new TextDecoder().decode(bytes);
    const reservations=pageReservesRights(html);
    if(reservations.metadata)throw new RetailerRightsError();
    if(reservations.photo)restrictPhoto();
    product = parseProduct(html, page.url, { requireExplicitIdentity: truncated });
  }
  if (!product) throw new ProductImportError("not_a_product");
  // Scotch & Soda's HTML route has more reliable product metadata but can
  // publish only an on-body primary image. After a successful exact-article
  // HTML parse, optionally enrich ONLY its colour-matching studio photos from
  // the public Product Ajax gallery. This is not a fallback for a blocked
  // or unproven product, and never overwrites the existing metadata.
  const scotchEndpoint=photoAllowed&&target.retailer==="scotchsoda"&&needsScotchPhotoGallery(product.imageUrls,pageUrl)?scotchPhotoGalleryEndpoint(pageUrl):null;
  if(scotchEndpoint&&!signal.aborted&&access(target.retailer,scotchEndpoint,"product-metadata")){
    try{
      const extraSignal=AbortSignal.any([signal,AbortSignal.timeout(3000)]);
      const {response}=await getRetailerResponse(scotchEndpoint,target.retailer,false,extraSignal,fetcher,"application/json",access);
      if(responseReservesRights(response.headers,true)){
        restrictPhoto();
        await response.body?.cancel();
        throw new RetailerRightsError();
      }
      const type=response.headers.get("content-type")??"";
      if(/^(?:application\/(?:json|javascript|x-javascript)|text\/(?:javascript|json))(?:;|$)/i.test(type)){
        const value=JSON.parse(new TextDecoder().decode(await readBounded(response,1_500_000)));
        const gallery=parseShopifyProduct(value,pageUrl);
        const studio=(gallery?.imageUrls??[]).filter(url=>isScotchStudioPhoto(url,pageUrl));
        product={...product,imageUrls:[...new Set([...studio,...product.imageUrls])].slice(0,8)};
      }else await response.body?.cancel();
    }catch(error){
      // A refused optional gallery is not a licence to fetch another photo.
      // Keep the already proven product details; only ordinary unavailability
      // (e.g. 404) may fall back to the original published gallery.
      if(error instanceof RetailerRightsError||error instanceof RetailerHttpError&&[401,403,429,451].includes(error.status))restrictPhoto();
    }
  }
    const { imageUrls, ...details } = product;
    let image: { contentType: string; base64: string } | null = null;
    let photoDimensions: {width:number;height:number}|undefined;
    // Keep the existing request, time and byte limits. Record a bounded
    // reason for a partial import instead of hiding why a photo is missing.
    const candidates = photoAllowed?imageUrls.filter(url=>retailerUrl(url,target.retailer,true)&&access(target.retailer,new URL(url),"wardrobe-photo")).slice(0,3):[];
    if(photoAllowed&&imageUrls.length&&!candidates.length)photoStatus="restricted";
    for (const candidate of candidates) {
      if(signal.aborted){photoStatus="timed_out";break;}
      try {
        const response = await getRetailerResponse(new URL(candidate), target.retailer, true, signal, fetcher,undefined,access,pageUrl);
        if(!isProductPhotoResponse(response.url,pageUrl,new URL(candidate))){
          await response.response.body?.cancel();photoStatus="quality_rejected";continue;
        }
        const declaredMime = (response.response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
        const mime = ["image/jpg", "image/pjpeg"].includes(declaredMime) ? "image/jpeg" : declaredMime;
        if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
          await response.response.body?.cancel();photoStatus="quality_rejected";continue;
        }
        const bytes = await readBounded(response.response, 2_000_000);
        const raster=inspectRasterImage(bytes);
        if (raster?.contentType !== mime || !isFullSizeProductPhoto(raster)){
          photoStatus="quality_rejected";continue;
        }
        image={contentType:mime,base64:base64(bytes)};
        photoDimensions={width:raster.width,height:raster.height};
        photoStatus="imported";
        break;
      } catch(error) {
        if(error instanceof RetailerRightsError||error instanceof RetailerHttpError&&[401,403,429,451].includes(error.status)){
          photoStatus="restricted";break;
        }
        if(signal.aborted||error instanceof Error&&["TimeoutError","AbortError"].includes(error.name)){
          photoStatus="timed_out";break;
        }
        if(error instanceof ProductPhotoIdentityError||error instanceof Error&&error.message==="Response too large")photoStatus="quality_rejected";
        else if(photoStatus!=="quality_rejected")photoStatus="unavailable";
      }
    }
    // Store a shareable product path, not tracking parameters or tokens from the pasted link.
    const source = productSourceUrl(pageUrl.href);
    if (!source) throw new ProductImportError("not_a_product");
    return { ...details, sourceUrl: source, image, photoStatus, ...(photoDimensions?{photoDimensions}:{}) };

}

// A user-directed import may consult a separate seller after an ASICS page
// HTTP 403. Never retry ASICS or its CDN after that refusal; rights, auth and
// quota errors do not qualify. Both lookups share the original time limit.
export async function fetchWardrobeProduct(target:{url:URL;retailer:string},fetcher:typeof fetch=fetch,access:RetailerAccess=reviewedRetailerAccess,options:{includePhoto?:boolean;allowIndependentSource?:boolean}={}):Promise<Awaited<ReturnType<typeof fetchRetailerProduct>>&{matchedSourceUrl?:string}>{
  const signal=AbortSignal.timeout(14000);
  const article=options.allowIndependentSource&&target.retailer==="asics"?asicsArticle(target.url):null;
  try{
    return await fetchRetailerProduct(target,fetcher,access,{includePhoto:options.includePhoto,signal});
  }catch(original){
    if(!article||signal.aborted||!(original instanceof RetailerHttpError)||original.status!==403)throw original;
    try{
      let listing=knownIndependentListing(article);
      if(!listing){
        const search=independentSearchUrl(article);
        if(!search)throw new ProductImportError("not_a_product");
        const {response}=await getRetailerResponse(search,"notre",false,signal,fetcher,"application/json",access);
        if(!/^application\/json(?:;|$)/i.test(response.headers.get("content-type")??"")){
          await response.body?.cancel();
          throw new ProductImportError("not_a_product");
        }
        listing=uniqueIndependentListing(JSON.parse(new TextDecoder().decode(await readBounded(response,200_000))));
      }
      const alternate=listing&&retailerUrl(listing.href,"notre");
      if(!alternate)throw new ProductImportError("not_a_product");
      const result=await fetchRetailerProduct(alternate,fetcher,access,{includePhoto:options.includePhoto,signal,expectedAsicsArticle:article});
      const sourceUrl=productSourceUrl(target.url.href);
      if(!sourceUrl)throw new ProductImportError("not_a_product");
      return {...result,sourceUrl,matchedSourceUrl:result.sourceUrl};
    }catch(error){
      console.info("wardrobe_independent_source_result",JSON.stringify({retailer:"notre",reason:error instanceof RetailerHttpError?"upstream_http":error instanceof RetailerRightsError?"rights_restriction":error instanceof ProductImportError?"product_evidence":"transport_or_parse",...(error instanceof RetailerHttpError?{upstreamStatus:error.status}:{})}));
      throw original;
    }
  }
}
