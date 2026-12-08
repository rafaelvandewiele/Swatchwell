import { changeStudioColour, studioOptions, type StudioGarment } from "../color-combinations/studio-model";
import type { CuratedColourCombination } from "../color-combinations/color-combinations";
export { STUDIO_GARMENTS as DEMO_GARMENTS, studioPresets as demoPresets, initialStudioCombination as initialDemoCombination } from "../color-combinations/studio-model";
export function demoOptions(current: CuratedColourCombination, garment: StudioGarment) {
  return studioOptions(current, garment, "public");
}
export function changeDemoColour(current: CuratedColourCombination, garment: StudioGarment, hex: string) {
  return changeStudioColour(current, garment, hex, "public");
}
