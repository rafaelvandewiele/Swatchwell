import { test } from "node:test";
import assert from "node:assert/strict";
import { billingReturnOrigin } from "./billing-return-origin.mjs";

const primary = "https://swatchwell.app";
const legacy = "https://swatchwell.veyca.dev";
const local = "http://localhost:5174";
const preview = "https://billing-sandbox.swatchwell.pages.dev";

test("live Checkout uses one canonical origin for stable request bytes", () => {
  for (const origin of [primary, legacy]) assert.equal(billingReturnOrigin(true, origin, undefined, "checkout"), primary);
});
test("live portal preserves the originating production account session", () => {
  for (const origin of [primary, legacy]) assert.equal(billingReturnOrigin(true, origin, local, "portal"), origin);
});
test("live mode rejects preview, localhost and untrusted origins", () => {
  for (const origin of [local, preview, "", "null", primary + "/", "https://swatchwell.app.evil.test"]) {
    for (const destination of ["checkout", "portal"]) assert.equal(billingReturnOrigin(true, origin, origin, destination), null);
  }
});
test("sandbox is explicitly configured and returns to the exact same isolated origin", () => {
  for (const origin of [local, preview]) for (const destination of ["checkout", "portal"]) {
    assert.equal(billingReturnOrigin(false, origin, origin, destination), origin);
    assert.equal(billingReturnOrigin(false, origin, undefined, destination), null);
    assert.equal(billingReturnOrigin(false, origin, origin === local ? preview : local, destination), null);
  }
});
test("sandbox cannot redirect to production or accept malformed settings", () => {
  const invalid = [primary, legacy, "https://swatchwell.pages.dev", "https://other.pages.dev", "http://localhost", "http://localhost:80", "http://localhost:0", "http://localhost:65536", "http://localhost:5174/", "http://localhost.evil.test:5174", "https://billing-sandbox.swatchwell.pages.dev.evil.test", "https://user@billing-sandbox.swatchwell.pages.dev", preview + "?a=1", preview + "#x", preview + ":443", " https://billing-sandbox.swatchwell.pages.dev", "javascript:alert(1)", ""];
  for (const origin of invalid) for (const destination of ["checkout", "portal"]) assert.equal(billingReturnOrigin(false, origin, origin, destination), null, origin);
});
test("unknown provider mode or destination is never a fallback to production", () => {
  for (const mode of [undefined, null, "false", 1]) assert.equal(billingReturnOrigin(mode, primary, local, "checkout"), null);
  assert.equal(billingReturnOrigin(true, primary, local, "unknown"), null);
});
