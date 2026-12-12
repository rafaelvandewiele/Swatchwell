import { normalizeProductSourceUrl } from "./product-source";
export { normalizeProductSourceUrl, normalizePrivateImportRequestUrl, sameProductSourceUrl } from "./product-source";
export { mergeImportedGarmentDetails } from "./product-import-draft";
export { suggestProductFromLink, type ProductLinkHints } from "./product-link-hints";
export { IMPORT_RETAILER_NAMES, CATALOG_RETAILER_NAMES } from "./retailer-directory";
export { isActiveImportUrl, isActiveImportRetailer, ACTIVE_IMPORT_RETAILER_IDS } from "./retailer-release";
export { importedDetailsTone, retailerImportHelp, type ImportFeedback, type ImportFeedbackTone } from "./import-feedback";
export { REMOVED_WARDROBE_PHOTO_KEY, isRemovedWardrobePhoto, scopedLegacyPhotoKeys, hasScopedLegacyPhoto, wardrobePhotoKeyAfterEdit } from "./wardrobe-photo";
export { screenPhotoComposition, photoDimensionQuality, type PhotoComposition, type PhotoDimensionQuality } from "./photo-composition";

export { verifiedAccountToken, confirmedDeletionOwner, hasNonterminalSubscription, type AccountActionAuth } from "./account-action";
export { hostedBillingUrl, type BillingDestination } from "./billing-url";

export const APP_NAME = "Swatchwell";

export const APP_DESCRIPTION =
  "Your personal color styling assistant";

export type ClothingCategory =
  | "pants"
  | "shirt"
  | "tshirt"
  | "polo"
  | "sweater"
  | "jacket"
  | "shoes"
  | "accessory";

export const GARMENT_PATTERNS = [
  "solid", "striped", "checked", "dotted", "herringbone", "houndstooth",
  "floral", "paisley", "printed", "other",
] as const;
export type GarmentPattern = (typeof GARMENT_PATTERNS)[number];
export const PATTERN_LABELS: Record<GarmentPattern, string> = {
  solid: "Solid", striped: "Striped", checked: "Checked", dotted: "Dotted",
  herringbone: "Herringbone", houndstooth: "Houndstooth", floral: "Floral",
  paisley: "Paisley", printed: "Printed", other: "Other pattern",
};
export function normalizeGarmentPattern(value: unknown): GarmentPattern | undefined {
  return typeof value === "string" && (GARMENT_PATTERNS as readonly string[]).includes(value)
    ? value as GarmentPattern : undefined;
}
export type ProductPhotoStatus = "imported" | "not_requested" | "restricted" | "not_found" | "quality_rejected" | "unavailable" | "timed_out";
export const PRODUCT_PHOTO_MESSAGES:Record<Exclude<ProductPhotoStatus,"imported">,string> = {
  not_requested:"Photo import was not requested. You can upload your own or authorised photo.",
  restricted:"The retailer restricted photo access. Product details are available; add your own or authorised photo.",
  not_found:"No matching product photo was found. Add your own or authorised photo.",
  quality_rejected:"No matching photo passed the image size and quality checks. Add your own or authorised photo.",
  unavailable:"The product photo could not be downloaded. Add your own or authorised photo.",
  timed_out:"The photo request timed out. Your imported product details are ready.",
};
export function productPhotoMessage(status:ProductPhotoStatus|undefined):string {
  return status&&status!=="imported"?PRODUCT_PHOTO_MESSAGES[status]:PRODUCT_PHOTO_MESSAGES.not_found;
}
export interface ImportedProduct {
  name: string;
  brand: string;
  category?: string;
  colors: string[];
  pattern?: GarmentPattern;
  sourceUrl: string;
  matchedSourceUrl?: string;
  image: { contentType: string; base64: string } | null;
  photoStatus?: ProductPhotoStatus;
  photoDimensions?: {width:number;height:number};
}

export const PRODUCT_IMPORT_MESSAGES = {
  "private_use_required": "Confirm that this import is for your own lawful private use.",
  "daily_limit": "The daily import limit has been reached. You can still add clothes manually.",
  "rate_limited": "Too many import requests. Try again in a minute.",
  "rights_not_verified": "Automatic import is restricted for this product. Keep the link and add a photo manually.",
  "unsupported_retailer": "This shop is not supported yet. You can still add the piece manually.",
  "authentication_required": "Sign in with a verified email address to import a product.",
  "invalid_url": "Enter a valid HTTPS product link.",
  "not_a_product": "No usable product details were found. Check the link or enter the garment manually.",
  "retailer_unavailable": "The shop could not be reached or does not allow automatic import. Add the piece manually instead.",
  "retailer_blocked": "The shop denied automatic access. Open the original product page and add a photo manually.",
  "retailer_busy": "The shop is limiting automatic requests. Use the link details or try again later.",
  "import_unavailable": "Product import is temporarily unavailable. Manual entry is still available.",
  "import_failed": "Could not import this product. Check the link or add the piece manually."
} as const;
export type ProductImportErrorCode = keyof typeof PRODUCT_IMPORT_MESSAGES;
export function productImportErrorCode(value: unknown): ProductImportErrorCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(PRODUCT_IMPORT_MESSAGES, value)
    ? value as ProductImportErrorCode : "import_failed";
}
// Keep the fallback behaviour identical on web and native clients.
export function canSuggestProductFromImportError(code: ProductImportErrorCode): boolean {
  return ["rights_not_verified","unsupported_retailer","retailer_unavailable","retailer_blocked","retailer_busy","not_a_product","import_unavailable","daily_limit","rate_limited"].includes(code);
}
export async function readProductImportError(error: unknown): Promise<ProductImportErrorCode> {
  const context = error && typeof error === "object" && "context" in error ? error.context : null;
  if (context && typeof context === "object" && "json" in context && typeof context.json === "function") {
    try {
      const body: unknown = await context.json();
      if (body && typeof body === "object" && "error" in body) {
        const code = productImportErrorCode(body.error);
        if (code === "retailer_unavailable" && "reason" in body) {
          if (body.reason === "access_denied") return "retailer_blocked";
          if (body.reason === "upstream_rate_limited") return "retailer_busy";
        }
        if (code !== "import_failed") return code;
      }
    } catch { /* An HTTP proxy can return a non-JSON response. */ }
    if ("status" in context && context.status === 401) return "authentication_required";
    if ("status" in context && context.status === 429) return "rate_limited";
    if ("status" in context && context.status === 503) return "import_unavailable";
  }
  return "import_failed";
}

const IMPORT_CATEGORIES = ["Shirts", "T-shirts", "Polo shirts", "Sweaters", "Trousers", "Outerwear", "Shoes", "Accessories"];
export function normalizeImportedProduct(value: unknown): ImportedProduct | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.name !== "string" || !raw.name.trim() || !Array.isArray(raw.colors) || typeof raw.sourceUrl !== "string") return null;
  const sourceUrl = normalizeProductSourceUrl(raw.sourceUrl);
  if (!sourceUrl) return null;
  const matchedSourceUrl=normalizeProductSourceUrl(raw.matchedSourceUrl);
  const colors = [...new Set(raw.colors.filter((color): color is string => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)).map(color => color.toUpperCase()))].slice(0, 6);
  let image: ImportedProduct["image"] = null;
  if (raw.image && typeof raw.image === "object") {
    const photo = raw.image as Record<string, unknown>;
    if (typeof photo.contentType === "string" && ["image/jpeg", "image/png", "image/webp"].includes(photo.contentType) &&
      typeof photo.base64 === "string" && photo.base64.length > 0 && photo.base64.length <= 2666668 &&
      photo.base64.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(photo.base64)) {
      image = { contentType: photo.contentType, base64: photo.base64 };
    }
  }
  // Only accept the enumerated result codes, never arbitrary retailer text.
  const status=raw.photoStatus;
  const photoStatus:ProductPhotoStatus|undefined=image?(status==="imported"?"imported":undefined):
    typeof status==="string"&&Object.prototype.hasOwnProperty.call(PRODUCT_PHOTO_MESSAGES,status)?status as Exclude<ProductPhotoStatus,"imported">:status==="imported"?"quality_rejected":undefined;
  const dimensions=raw.photoDimensions;
  let photoDimensions:ImportedProduct["photoDimensions"];
  if(image&&dimensions&&typeof dimensions==="object"&&"width" in dimensions&&"height" in dimensions){
    const {width,height}=dimensions;
    if(typeof width==="number"&&typeof height==="number"&&Number.isInteger(width)&&Number.isInteger(height)&&Math.min(width,height)>=600&&Math.max(width,height)>=1000&&width<=12000&&height<=12000&&width*height<=32_000_000)photoDimensions={width,height};
  }
  return {
    name: raw.name.trim().slice(0, 70), brand: typeof raw.brand === "string" ? raw.brand.trim().slice(0, 50) : "",
    category: typeof raw.category === "string" && IMPORT_CATEGORIES.includes(raw.category) ? raw.category : undefined,
    colors, pattern: normalizeGarmentPattern(raw.pattern), sourceUrl, image,
    ...(matchedSourceUrl&&matchedSourceUrl!==sourceUrl?{matchedSourceUrl}:{}),
    ...(photoStatus?{photoStatus}:{}),
    ...(photoDimensions?{photoDimensions}:{}),
  };
}

// Local, user-selected transfer file. It is not a permission grant for the
// server importer, and never contains raw retailer HTML or cookies.
export const PRIVATE_PRODUCT_FORMAT = "swatchwell-private-product-v1";
export const MAX_PRIVATE_PRODUCT_FILE_BYTES = 2_700_000;
export function parsePrivateProductFile(text: string): ImportedProduct | null {
  if(typeof text !== "string" || !text.length || text.length > MAX_PRIVATE_PRODUCT_FILE_BYTES)return null;
  try {
    const raw:unknown=JSON.parse(text);
    if(!raw||typeof raw!=="object"||!("format" in raw)||raw.format!==PRIVATE_PRODUCT_FORMAT||!("product" in raw))return null;
    const product=normalizeImportedProduct(raw.product);
    // A malformed attached photo is a corrupt transfer, not silent success.
    if(!product || (raw.product && typeof raw.product==="object" && "image" in raw.product && raw.product.image!==null && !product.image))return null;
    return product;
  } catch { return null; }
}

export interface ClothingItem {
  id: string;
  name: string;
  category: ClothingCategory;
  color: string;
  extraColors?: string[];
  pattern?: GarmentPattern;
}

export { commitWardrobeMutation, mergeWardrobeMutation, WardrobeSyncConflict, type WardrobeMutation, type WardrobeStore, type WardrobeSnapshot } from "./wardrobe-sync";

export { favouriteId, favouriteItemIds, applyFavouriteChange, commitFavouriteChange, type FavouriteChange, type FavouriteStore, type FavouriteSnapshot } from "./favourite-sync";

export { readColourSnapshot, commitColourChange, ColourSyncConflict, type ColourSnapshot, type ColourStore } from './colour-sync';
