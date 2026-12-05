import { describe, expect, it } from "vitest";
import { fetchRetailerProduct } from "./fetch-product";
import { retailerUrl } from "./product";

// Public product URLs. No user credentials, tracking parameters, or private data.
// Intentionally opt-in: retailer network/stock changes are not unit-test failures.
describe.skipIf(process.env.SWATCHWELL_LIVE_IMPORT !== "1")("live retailer product import", () => {
  it.each([
    ["Charles Tyrwhitt", "https://www.charlestyrwhitt.com/eu/en_IE/non-iron-herringbone-stripe-shirt-%E2%80%93-light-blue/FOH0004LBU.html"],
    ["Massimo Dutti", "https://www.massimodutti.com/nl/regular-fit-overhemd-met-fijne-strepenprint-l02107263?pelement=65420130"],
  ])("imports %s", async (retailer, link) => {
    const target = retailerUrl(link);
    expect(target).not.toBeNull();
    const result = await fetchRetailerProduct(target!);
    // Log only a diagnostic summary, not the image itself or raw HTML.
    console.info(retailer, JSON.stringify({
      name: result.name, category: result.category, pattern: result.pattern,
      colors: result.colors, photo: result.image?.contentType ?? null,
    }));
    expect(result.name.length).toBeGreaterThan(0);
    expect(result.category).toBe("Shirts");
    expect(result.colors.length).toBeGreaterThan(0);
    expect(["striped", "herringbone"]).toContain(result.pattern);
    expect(result.image).not.toBeNull();
  }, 20_000);
});
