import { describe, expect, it } from "vitest";
import { CURATED_COLOUR_COMBINATIONS } from "../color-combinations/color-combinations";
import { changeDemoColour, DEMO_GARMENTS, demoOptions, demoPresets, initialDemoCombination } from "./marketing-demo";
import { marketingText } from "./marketing-copy";

describe("public colour studio demo", () => {
  it("uses the real catalogue and valid default colours", () => {
    const initial = initialDemoCombination();
    expect(initial).toBeDefined();
    expect(CURATED_COLOUR_COMBINATIONS).toContain(initial);
    for (const garment of DEMO_GARMENTS) expect(demoOptions(initial, garment)).toContainEqual(initial[garment]);
  });
  it("has three actual catalogue presets", () => {
    const presets = demoPresets();
    expect(presets.map(preset => preset.combination.id)).toEqual([
      "navy-blue-off-white-beige", "camel-cream-stone", "dark-grey-light-grey-black",
    ]);
    for (const preset of presets) expect(CURATED_COLOUR_COMBINATIONS).toContain(preset.combination);
  });
  it("keeps all displayed choices compatible with the real catalogue", () => {
    const catalogue = new Set(CURATED_COLOUR_COMBINATIONS);
    const invalid: string[] = [];
    let checked = 0;
    for (const current of catalogue) {
      for (const garment of DEMO_GARMENTS) {
        for (const choice of demoOptions(current, garment)) {
          const next = changeDemoColour(current, garment, choice.hex);
          checked++;
          if (!catalogue.has(next) || next[garment].hex !== choice.hex ||
              (garment !== "upper" && next.upper !== current.upper) ||
              (garment === "trousers" && next.shirt !== current.shirt)) {
            invalid.push(current.id + ":" + garment + ":" + choice.hex);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(invalid).toEqual([]);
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
