import { describe, expect, it } from "vitest";
import { CURATED_COLOUR_COMBINATIONS } from "../color-combinations/color-combinations";
import { changeDemoColour, DEMO_GARMENTS, demoOptions, initialDemoCombination } from "./marketing-demo";
import { marketingText } from "./marketing-copy";

describe("public colour studio demo", () => {
  it("uses the real catalogue and valid default colours", () => {
    const initial = initialDemoCombination();
    expect(initial).toBeDefined();
    expect(CURATED_COLOUR_COMBINATIONS).toContain(initial);
    for (const garment of DEMO_GARMENTS) expect(demoOptions(initial, garment)).toContainEqual(initial[garment]);
  });
  it("keeps all displayed choices compatible with the real catalogue", () => {
    for (const current of CURATED_COLOUR_COMBINATIONS) {
      for (const garment of DEMO_GARMENTS) {
        for (const choice of demoOptions(current, garment)) {
          const next = changeDemoColour(current, garment, choice.hex);
          expect(CURATED_COLOUR_COMBINATIONS).toContain(next);
          expect(next[garment].hex).toBe(choice.hex);
          if (garment !== "upper") expect(next.upper).toBe(current.upper);
          if (garment === "trousers") expect(next.shirt).toBe(current.shirt);
        }
      }
    }
  });
  it("preserves the current combination for invalid selections", () => {
    const initial = initialDemoCombination();
    for (const garment of DEMO_GARMENTS) expect(changeDemoColour(initial, garment, "#123456")).toBe(initial);
  });
  it("provides localised demo and solution copy", () => {
    for (const language of ["en","nl","fr","de"] as const) {
      expect(marketingText(language,"demoTitle").length).toBeGreaterThan(10);
      expect(marketingText(language,"solutionShopping").length).toBeGreaterThan(10);
    }
  });
});
