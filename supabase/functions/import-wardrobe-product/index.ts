import { retailerUrl } from "./product.ts";
import { fetchRetailerProduct, ProductImportError, readBounded } from "./fetch-product.ts";
import { createImportLimiter } from "./limiter.ts";
import { reserveDailyQuota } from "./quota.ts";

const reserveImport = createImportLimiter();

const allowedOrigin = (origin: string) =>
  origin === "https://swatchwell.veyca.dev" ||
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

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json(origin, { error: "method_not_allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!authorization?.startsWith("Bearer ") || !projectUrl || !anonKey) return json(origin, { error: "authentication_required" }, 401);
  let userId: string;
  try {
    const auth = await fetch(projectUrl + "/auth/v1/user", {
      headers: { Authorization: authorization, apikey: anonKey },
      signal: AbortSignal.timeout(4000),
    });
    if (!auth.ok) { await auth.body?.cancel(); return json(origin, { error: "authentication_required" }, 401); }
    const user = await auth.json();
    if (typeof user.id !== "string" || !user.email_confirmed_at) return json(origin, { error: "authentication_required" }, 401);
    userId = user.id;
  } catch { return json(origin, { error: "authentication_required" }, 401); }

  let link: unknown;
  try { link = JSON.parse(new TextDecoder().decode(await readBounded(new Response(req.body), 4096))).url; }
  catch { return json(origin, { error: "invalid_url" }, 400); }
  const target = typeof link === "string" ? retailerUrl(link.trim()) : null;
  if (!target) return json(origin, { error: "unsupported_retailer" }, 400);
  const release = reserveImport(userId);
  if (!release) return json(origin, { error: "rate_limited" }, 429);

  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceKey) return json(origin, { error: "import_unavailable" }, 503);
    let allowed: boolean;
    try { allowed = await reserveDailyQuota(projectUrl, serviceKey, userId); }
    catch { return json(origin, { error: "import_unavailable" }, 503); }
    if (!allowed) return json(origin, { error: "daily_limit" }, 429);
    return json(origin, await fetchRetailerProduct(target));
  } catch (error) {
    return json(origin, { error: error instanceof ProductImportError ? error.code : "retailer_unavailable" }, 422);
  } finally { release(); }
});
