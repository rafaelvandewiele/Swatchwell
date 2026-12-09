import {discardResponse} from "./response-body.ts";

// Only the authenticated server handler may reserve quota. Fail closed.
export async function reserveDailyQuota(projectUrl: string, serviceKey: string, userId: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const response = await fetcher(projectUrl + "/rest/v1/rpc/reserve_wardrobe_import", {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user_id: userId }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) { discardResponse(response); throw new Error("Quota unavailable"); }
  const allowed: unknown = await response.json();
  if (typeof allowed !== "boolean") throw new Error("Invalid quota result");
  return allowed;
}
