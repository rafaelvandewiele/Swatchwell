import { CURATED_COLOUR_COMBINATIONS, type CuratedColourCombination, type FirstGarment, type GarmentColour } from "./color-combinations";

export type StudioGarment = "upper" | "shirt" | "trousers";
export type StudioScope = "public" | "full";
export const STUDIO_GARMENTS = ["upper", "shirt", "trousers"] as const;
export const STUDIO_LABELS = { upper: "Upper layer", shirt: "Shirt", trousers: "Trousers" } as const;

const DEMO_HEX: Record<StudioGarment, readonly string[]> = {
  upper: ["#263B55", "#B68B61", "#3C4146", "#69745A"],
  shirt: ["#F1EDE3", "#E8DDC8", "#C5C7C5", "#B8CAD8"],
  trousers: ["#D7C5A8", "#C8BDAA", "#242424", "#263B55"],
};
export const PUBLIC_COMBINATIONS = CURATED_COLOUR_COMBINATIONS.filter(item =>
  STUDIO_GARMENTS.every(garment => DEMO_HEX[garment].includes(item[garment].hex))
);
const PRESETS = [
  ["presetClassic", "navy-blue-off-white-beige"],
  ["presetWarm", "camel-cream-stone"],
  ["presetMono", "dark-grey-light-grey-black"],
] as const;
export function studioPresets() {
  return PRESETS.flatMap(([label, id]) => {
    const combination = PUBLIC_COMBINATIONS.find(item => item.id === id);
    return combination ? [{ label, combination }] : [];
  });
}
export function initialStudioCombination(): CuratedColourCombination {
  return studioPresets()[0]?.combination ?? PUBLIC_COMBINATIONS[0] ?? CURATED_COLOUR_COMBINATIONS[0];
}
function catalogue(scope: StudioScope) {
  return scope === "public" ? PUBLIC_COMBINATIONS : CURATED_COLOUR_COMBINATIONS;
}
function matching(current: CuratedColourCombination, garment: StudioGarment, scope: StudioScope, anchor: FirstGarment) {
  return catalogue(scope).filter(item =>
    (garment === anchor || item[anchor].hex === current[anchor].hex) &&
    (garment === anchor || garment === "shirt" || item.shirt.hex === current.shirt.hex)
  );
}
export function studioOptions(current: CuratedColourCombination, garment: StudioGarment, scope: StudioScope = "full", anchor: FirstGarment = "upper"): GarmentColour[] {
  return [...new Map(matching(current, garment, scope, anchor).map(item => [item[garment].hex, item[garment]])).values()];
}
export function changeStudioColour(current: CuratedColourCombination, garment: StudioGarment, hex: string, scope: StudioScope = "full", anchor: FirstGarment = "upper"): CuratedColourCombination {
  const candidates = matching(current, garment, scope, anchor).filter(item => item[garment].hex === hex);
  const score = (item: CuratedColourCombination) => STUDIO_GARMENTS.reduce((sum,key) =>
    sum + (item[key].hex === current[key].hex ? (key === "shirt" ? 2 : 1) : 0), 0);
  return candidates.reduce<CuratedColourCombination | undefined>((best,item) =>
    !best || score(item)>score(best) ? item : best, undefined) ?? current;
}
