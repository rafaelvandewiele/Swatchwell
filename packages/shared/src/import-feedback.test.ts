import { describe, expect, it } from "vitest";
import { IMPORT_RETAILER_NAMES } from "./retailer-directory";
import { importedDetailsTone, retailerImportHelp } from "./import-feedback";

describe("product import feedback", () => {
  it("only reports full success when the photo, colour and category are all available", () => {
    expect(importedDetailsTone(true, true, true)).toBe("success");
    for (const photo of [false, true]) for (const colour of [false, true]) for (const category of [false, true]) {
      if (!photo || !colour || !category) expect(importedDetailsTone(photo, colour, category)).toBe("warning");
    }
  });
  it("gives every recognised retailer historical, non-guaranteed guidance", () => {
    for (const shop of IMPORT_RETAILER_NAMES) expect(retailerImportHelp(shop).length).toBeGreaterThan(35);
    expect(retailerImportHelp("Zalando")).toContain("refused");
    expect(retailerImportHelp("Lacoste")).toContain("refused");
    expect(retailerImportHelp("ASICS")).toContain("exact same article");
    expect(retailerImportHelp("Charles Tyrwhitt")).toContain("previous sample");
    expect(retailerImportHelp("ZEB")).toContain("mixed");
    expect(retailerImportHelp("PME Legend")).toContain("incomplete");
    expect(retailerImportHelp("Unknown shop")).toContain("not yet been verified");
  });
});
