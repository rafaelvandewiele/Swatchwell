import { describe, expect, it } from "vitest";
import { analyzeOutfitHarmony, generateOutfits } from "./index";
import { normalizeGarmentPattern, type ClothingItem } from "@swatchwell/shared";

describe("garment patterns", () => {
  const top = { id: "shirt", name: "Shirt", color: "#A9C9E9" };
  const pants = { id: "pants", name: "Trousers", color: "#172D50" };
  it("preserves colour-only and single-pattern scores", () => {
    const base = analyzeOutfitHarmony([top, pants]);
    expect(analyzeOutfitHarmony([{ ...top, pattern: "striped" }, { ...pants, pattern: "solid" }]).score).toBe(base.score);
    expect(normalizeGarmentPattern(undefined)).toBeUndefined();
    expect(normalizeGarmentPattern("unsupported")).toBeUndefined();
  });
  it("penalises competing patterns and explains why", () => {
    const one = analyzeOutfitHarmony([{ ...top, pattern: "striped" }, pants]);
    const two = analyzeOutfitHarmony([{ ...top, pattern: "striped" }, { ...pants, pattern: "checked" }]);
    expect(two.score).toBe(one.score - 7);
    expect(two.recommendations).toContain("Several patterned pieces can compete for attention. Balance them with solid pieces.");
  });
  it("passes patterns through the outfit generator", () => {
    const wardrobe: ClothingItem[] = [
      { ...top, category: "shirt", pattern: "striped" },
      { ...pants, category: "pants", pattern: "checked" },
      { ...pants, id: "plain", category: "pants", pattern: "solid" },
    ];
    const outfits = generateOutfits(wardrobe);
    expect(outfits[0].items.map((item) => item.id)).toContain("plain");
    expect(outfits[1].harmony.normalizedGarments.map((item) => item.pattern)).toContain("checked");
  });
});
