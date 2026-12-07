import { retailerUrl } from "./product.ts";
import { normalizePrivateImportRequestUrl } from "./product-evidence.ts";
import { fetchRetailerProduct, ProductImportError, readBounded } from "./fetch-product.ts";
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

export function createImportHandler(config: ImportConfig, fetcher: typeof fetch = fetch, access:RetailerAccess=reviewedRetailerAccess) {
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
    if (!auth.ok) { await auth.body?.cancel(); return json(origin, { error: "authentication_required" }, 401); }
    const user = await auth.json();
    if (typeof user.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id) || !user.email_confirmed_at || user.is_anonymous === true) return json(origin, { error: "authentication_required" }, 401);
    userId = user.id;
  } catch { return json(origin, { error: "authentication_required" }, 401); }

  let link: string;
  let privateUse=false;
  let includePhoto=false;
  try {
    if (Number(req.headers.get("content-length")) > 4096) throw new Error("Too large");
    const body=JSON.parse(new TextDecoder().decode(await readBounded(new Response(req.body),4096)));
    if(typeof body?.url!=="string"||!body.url.trim())throw new Error("Missing URL");
    link=body.url.trim();
    privateUse=body.purpose==="private-wardrobe-v1"&&body.privateUse===true;
    includePhoto=body.includePhoto===true;
  }
  catch { return json(origin, { error: "invalid_url" }, 400); }
  const normalized=normalizePrivateImportRequestUrl(link);
  if(!normalized)return json(origin,{error:"invalid_url"},400);
  const target=retailerUrl(normalized);
  if (!target) return json(origin, { error: "unsupported_retailer" }, 400);
  // Refuse unreviewed sources before reserving quota or contacting the shop.
  if(!access(target.retailer,target.url,"product-metadata"))return json(origin,{error:"rights_not_verified"},403);
  // A confirmation describes the user's purpose; it cannot grant retailer access.
  if(!privateUse)return json(origin,{error:"private_use_required"},400);
  const release = reserveImport(userId);
  if (!release) return json(origin, { error: "rate_limited" }, 429);

  try {
    if (!serviceKey) return json(origin, { error: "import_unavailable" }, 503);
    let allowed: boolean;
    try { allowed = await reserveDailyQuota(projectUrl, serviceKey, userId, fetcher); }
    catch { return json(origin, { error: "import_unavailable" }, 503); }
    if (!allowed) return json(origin, { error: "daily_limit" }, 429);
    return json(origin, await fetchRetailerProduct(target, fetcher,access,{includePhoto}));
  } catch (error) {
    if(error instanceof RetailerRightsError)return json(origin,{error:"rights_not_verified"},403);
    return json(origin, { error: error instanceof ProductImportError ? error.code : "retailer_unavailable" }, 422);
  } finally { release(); }
  };
}
