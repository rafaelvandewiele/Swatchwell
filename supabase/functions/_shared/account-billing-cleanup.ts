import { stripeModeFromSecret } from "./checkout-customer.mjs";
import { verifiedCheckoutRows, verifiedSubscriptionRows, completedCheckoutSubscriptionsExist } from "./stripe-owned-history.ts";

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;
const validId = (value: unknown, prefix: string): value is string =>
  typeof value === "string" && value.startsWith(prefix) && /^[A-Za-z0-9_]+$/.test(value) && value.length > prefix.length;
const resourceMissing = (response: Response, body: JsonRecord | null) =>
  response.status === 404 && record(body?.error)?.code === "resource_missing";

export interface BillingCleanupInput {
  accountId: string;
  customerId: string | null;
  subscriptionId: string | null;
  stripeKey: string;
}

// Customer deletion is terminal and Stripe cancels all of that customer's active
// subscriptions. Verify account ownership before invoking the destructive API.
export async function cleanupStripeAccount(input: BillingCleanupInput, request: typeof fetch = fetch): Promise<void> {
  const { accountId, subscriptionId, stripeKey } = input;
  let { customerId } = input;
  const mode=stripeModeFromSecret(stripeKey);
  if (!accountId || mode===null) throw new Error("Missing billing configuration");
  if (customerId !== null && !validId(customerId, "cus_")) throw new Error("Invalid billing customer");
  if (subscriptionId !== null && !validId(subscriptionId, "sub_")) throw new Error("Invalid billing subscription");
  const headers = { Authorization: "Bearer " + stripeKey };
  const load = async (path: string, method = "GET") => {
    const response = await request("https://api.stripe.com/v1/" + path, { method, headers, redirect:"error", signal:AbortSignal.timeout(12000) });
    return { response, body: record(await response.json()) };
  };

  if (subscriptionId !== null) {
    const { response, body } = await load("subscriptions/" + encodeURIComponent(subscriptionId));
    if (!resourceMissing(response, body)) {
      if (!response.ok || body?.id !== subscriptionId || body.object!=="subscription" || body.livemode!==mode || record(body.metadata)?.user_id!==accountId) throw new Error("Could not verify subscription identity and mode");
      const linkedCustomer = typeof body.customer === "string" ? body.customer : record(body.customer)?.id;
      if (!validId(linkedCustomer, "cus_") || (customerId !== null && customerId !== linkedCustomer)) {
        throw new Error("Subscription customer mismatch");
      }
      customerId = linkedCustomer;
    } else if (customerId === null) {
      // A stale local subscription alone cannot identify the original customer.
      throw new Error("Cannot verify missing subscription customer");
    }
  }
  if (customerId === null) return;

  const path = "customers/" + encodeURIComponent(customerId);
  const existing = await load(path);
  if (!existing.response.ok || existing.body?.id !== customerId || existing.body.object!=="customer") throw new Error("Could not verify customer");
  // Stripe still returns a minimal tombstone for a customer already deleted.
  if (existing.body.deleted === true) return;
  if (existing.body.livemode!==mode || record(existing.body.metadata)?.user_id !== accountId) throw new Error("Customer account or mode mismatch");

  // A checkout link can remain usable independently of the app. Expire every
  // verified open subscription session before deleting the customer. A
  // concurrently completed session is not treated as an expired one; retry
  // from fresh history and verify the corresponding subscription first.
  const owner={userId:accountId,customerId,livemode:mode};
  const historyPath="checkout/sessions?customer="+encodeURIComponent(customerId)+"&limit=100";
  const subscriptionPath="subscriptions?customer="+encodeURIComponent(customerId)+"&status=all&limit=100";
  const readHistory=async()=>{
    const result=await load(historyPath);
    const sessions=verifiedCheckoutRows(result.body,owner);
    if(!result.response.ok||!sessions)throw new Error("Could not verify checkout history");
    return sessions;
  };
  const readSubscriptions=async()=>{
    const result=await load(subscriptionPath);
    const rows=verifiedSubscriptionRows(result.body,owner);
    if(!result.response.ok||!rows)throw new Error("Could not verify subscriptions");
    return rows;
  };
  const sessions=await readHistory();
  const subscriptions=await readSubscriptions();
  if(!completedCheckoutSubscriptionsExist(sessions,subscriptions)||
      subscriptionId!==null&&!subscriptions.some(row=>row.id===subscriptionId))throw new Error("Could not verify completed subscriptions");
  const open=sessions.filter(row=>row.status==="open");
  for(const session of open){
    const expired=await load("checkout/sessions/"+encodeURIComponent(String(session.id))+"/expire","POST");
    const verified=verifiedCheckoutRows({object:"list",has_more:false,data:[expired.body]},owner);
    if(!expired.response.ok||!verified||verified[0].id!==session.id||verified[0].status!=="expired")throw new Error("Could not expire checkout; retry with fresh history");
  }
  // Re-read after the external mutations. Do not delete the customer if any
  // open session, newly completed unverified session or foreign row remains.
  if(open.length){
    const finalHistory=await readHistory();
    const finalSubscriptions=await readSubscriptions();
    if(finalHistory.some(row=>row.status==="open")||!completedCheckoutSubscriptionsExist(finalHistory,finalSubscriptions)||
       subscriptionId!==null&&!finalSubscriptions.some(row=>row.id===subscriptionId))throw new Error("Checkout remains open or unverified");
  }
  const removed = await load(path, "DELETE");
  if (removed.response.ok && removed.body?.id === customerId && removed.body.object==="customer" && removed.body.deleted === true) return;
  // A concurrent deletion may have succeeded. Confirm the terminal tombstone.
  if (resourceMissing(removed.response, removed.body)) {
    const final = await load(path);
    if (final.response.ok && final.body?.id === customerId && final.body.object==="customer" && final.body.deleted === true) return;
  }
  throw new Error("Could not delete billing customer");
}
