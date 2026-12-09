import { isActiveImportRetailer } from "./retailer-release.ts";
import { isKnownRetailerNavigation } from "./retailer-navigation.ts";
import { retailerUrl } from "./product.ts";
import {discardResponse} from "./response-body.ts";
import { normalizePrivateImportRequestUrl } from "./product-evidence.ts";
import { fetchWardrobeProduct, ProductImportError, RetailerHttpError, readBounded } from "./fetch-product.ts";
import { createImportLimiter } from "./limiter.ts";
import { reserveDailyQuota } from "./quota.ts";
import { reviewedRetailerAccess, RetailerRightsError, type RetailerAccess } from "./rights-policy.ts";

const allowedOrigin = (origin: string) =>
  origin === "https://swatchwell.app" || origin === "https://swatchwell.veyca.dev" ||
  origin === "https://swatchwell.pages.dev" ||
  /^https:\/\/[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(origin) ||
  /^http:\/\/localhost:\d+$/.test(origin);
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": allowedOrigin(origin) ? origin : "https://swatchwell.veyca.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (origin: string, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });

export interface ImportConfig {
  projectUrl?: string;
  anonKey?: string;
  serviceKey?: string;
}

// User-directed mode restores one explicit product import at a time.
// It is not a general fetch proxy or a statement of retailer permission.
// The independent transport checks, response restrictions, exact variants,
// verified account, consent, quotas and photo validation all remain active.
export const userDirectedRetailerAccess:RetailerAccess=(retailer,url,purpose)=>{
  if(purpose!=="product-metadata"&&purpose!=="wardrobe-photo")return false;
  return !url.hash&&Boolean(retailerUrl(url.href,retailer,purpose==="wardrobe-photo"));
};
// Full-catalogue constructor for controlled diagnostics and regression tests.
// The production entry point must use createActiveImportHandler instead.
export function createUserDirectedImportHandler(config:ImportConfig,fetcher:typeof fetch=fetch){
  return createImportHandler(config,fetcher,userDirectedRetailerAccess);
}
export function createActiveImportHandler(config:ImportConfig,fetcher:typeof fetch=fetch){
  const access:RetailerAccess=(retailer,url,purpose)=>isActiveImportRetailer(retailer)&&userDirectedRetailerAccess(retailer,url,purpose);
  return createImportHandler(config,fetcher,access,isActiveImportRetailer);
}

// Retain the independently reviewed mode for source-specific policies/tests.
export function createImportHandler(config: ImportConfig, fetcher: typeof fetch = fetch, access:RetailerAccess=reviewedRetailerAccess, available:(id:string)=>boolean=()=>true) {
  const reserveImport = createImportLimiter();
  return async (req: Request): Promise<Response> => {
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json(origin, { error: "method_not_allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  const { projectUrl, anonKey, serviceKey } = config;
  if (!authorization?.startsWith("Bearer ") || !projectUrl || !anonKey) return json(origin, { error: "authentication_required" }, 401);
  let userId: string;
  try {
    const auth = await fetcher(projectUrl + "/auth/v1/user", {
      headers: { Authorization: authorization, apikey: anonKey },
      signal: AbortSignal.timeout(4000),
    });
    if (!auth.ok) { discardResponse(auth); return json(origin, { error: "authentication_required" }, 401); }
    const user = await auth.json();
    if (typeof user.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id) || !user.email_confirmed_at || user.is_anonymous === true) return json(origin, { error: "authentication_required" }, 401);
    userId = user.id;
  } catch { return json(origin, { error: "authentication_required" }, 401); }

  let link: string;
  let privateUse=false;
  let includePhoto=false;
  let allowIndependentSource=false;
  try {
    if (Number(req.headers.get("content-length")) > 4096) throw new Error("Too large");
    const body=JSON.parse(new TextDecoder().decode(await readBounded(new Response(req.body),4096)));
    if(typeof body?.url!=="string"||!body.url.trim())throw new Error("Missing URL");
    link=body.url.trim();
    privateUse=body.purpose==="private-wardrobe-v1"&&body.privateUse===true;
    includePhoto=body.includePhoto===true;
    allowIndependentSource=body.allowIndependentSource===true;
  }
  catch { return json(origin, { error: "invalid_url" }, 400); }
  if(isKnownRetailerNavigation(link))return json(origin,{error:"not_a_product"},422);
  const normalized=normalizePrivateImportRequestUrl(link);
  if(!normalized)return json(origin,{error:"invalid_url"},400);
  const target=retailerUrl(normalized);
  if (!target || !available(target.retailer)) return json(origin, { error: "unsupported_retailer" }, 400);
  // Enforce the selected server-side access policy before reserving quota or contacting the shop.
  if(!access(target.retailer,target.url,"product-metadata"))return json(origin,{error:"rights_not_verified"},403);
  // Require explicit user intent before any external product request.
  if(!privateUse)return json(origin,{error:"private_use_required"},400);
  const release = reserveImport(userId);
  if (!release) return json(origin, { error: "rate_limited" }, 429);

  try {
    if (!serviceKey) return json(origin, { error: "import_unavailable" }, 503);
    let allowed: boolean;
    try { allowed = await reserveDailyQuota(projectUrl, serviceKey, userId, fetcher); }
    catch { return json(origin, { error: "import_unavailable" }, 503); }
    if (!allowed) return json(origin, { error: "daily_limit" }, 429);
    const product=await fetchWardrobeProduct(target,fetcher,access,{includePhoto,allowIndependentSource});
    // A bounded outcome helps diagnose partial imports. Never log the URL,
    // garment name, user identity, image bytes, headers or query values.
    console.info("wardrobe_import_result",JSON.stringify({
      retailer:target.retailer,reason:"product_imported",photoStatus:product.photoStatus,
      hasIndependentMatch:Boolean(product.matchedSourceUrl),
    }));
    return json(origin,product);
  } catch (error) {
    // Deliberately omit user IDs, pasted URLs, headers, bodies and exception
    // messages. A bounded diagnostic distinguishes an upstream HTTP refusal,
    // a timeout, product evidence failure and other transport errors.
    const reason=error instanceof RetailerHttpError?"upstream_http":
      error instanceof RetailerRightsError?"rights_restriction":
      error instanceof ProductImportError?"product_evidence":
      error instanceof Error&&["TimeoutError","AbortError"].includes(error.name)?"timeout":"transport_or_parse";
    console.info("wardrobe_import_result",JSON.stringify({retailer:target.retailer,reason,...(error instanceof RetailerHttpError?{upstreamStatus:error.status}:{})}));
    if(error instanceof RetailerRightsError)return json(origin,{error:"rights_not_verified"},403);
    // Retain the legacy error code so already-installed clients still use
    // their local link fallback. New clients recognise only bounded reasons.
    if(error instanceof RetailerHttpError){
      const reason=[401,403,451].includes(error.status)?"access_denied":error.status===429?"upstream_rate_limited":undefined;
      if(reason)return json(origin,{error:"retailer_unavailable",reason},422);
    }
    return json(origin, { error: error instanceof ProductImportError ? error.code : "retailer_unavailable" }, 422);
  } finally { release(); }
  };
}
