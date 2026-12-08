import { CURATED_COLOUR_COMBINATIONS, getFirstColourOptions, getMatchingShirtColours, getMatchingThirdColours, type CuratedColourCombination } from "../color-combinations/color-combinations";

export type DemoGarment = "upper" | "shirt" | "trousers";
export const DEMO_GARMENTS = ["upper", "shirt", "trousers"] as const;

const PRESETS = [
  ["presetClassic", "navy-blue-off-white-beige"],
  ["presetWarm", "camel-cream-stone"],
  ["presetMono", "dark-grey-light-grey-black"],
] as const;

export function demoPresets() {
  return PRESETS.flatMap(([label, id]) => {
    const combination = CURATED_COLOUR_COMBINATIONS.find(item => item.id === id);
    return combination ? [{ label, combination }] : [];
  });
}

export function initialDemoCombination(): CuratedColourCombination {
  return CURATED_COLOUR_COMBINATIONS.find(item => item.id === "navy-blue-off-white-beige") ?? CURATED_COLOUR_COMBINATIONS[0];
}

export function demoOptions(combination: CuratedColourCombination, garment: DemoGarment) {
  switch (garment) {
    case "upper": return getFirstColourOptions("upper");
    case "shirt": return getMatchingShirtColours("upper", combination.upper.hex);
    case "trousers": return getMatchingThirdColours("upper", combination.upper.hex, combination.shirt.hex);
  }
}

// Match only actual catalogue entries. Preserve the existing downstream colours
// wherever possible; if they become incompatible, select a valid alternative.
export function changeDemoColour(current: CuratedColourCombination, garment: DemoGarment, hex: string): CuratedColourCombination {
  if (!demoOptions(current, garment).some(colour => colour.hex === hex)) return current;
  const candidates = CURATED_COLOUR_COMBINATIONS.filter(item =>
    item[garment].hex === hex &&
    (garment === "upper" || item.upper.hex === current.upper.hex) &&
    (garment !== "trousers" || item.shirt.hex === current.shirt.hex)
  );
  return candidates.reduce<CuratedColourCombination | undefined>((best, item) => {
    const score = (candidate: CuratedColourCombination) => DEMO_GARMENTS.reduce((sum, key) =>
      sum + (candidate[key].hex === current[key].hex ? (key === "shirt" ? 2 : 1) : 0), 0);
    return !best || score(item) > score(best) ? item : best;
  }, undefined) ?? current;
}
