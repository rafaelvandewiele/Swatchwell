export const APP_NAME = "Swatchwell";

export const APP_DESCRIPTION =
  "Your personal color styling assistant";

export type ClothingCategory =
  | "pants"
  | "shirt"
  | "tshirt"
  | "polo"
  | "sweater"
  | "jacket"
  | "shoes"
  | "accessory";

export const GARMENT_PATTERNS = [
  "solid", "striped", "checked", "dotted", "herringbone", "houndstooth",
  "floral", "paisley", "printed", "other",
] as const;
export type GarmentPattern = (typeof GARMENT_PATTERNS)[number];
export const PATTERN_LABELS: Record<GarmentPattern, string> = {
  solid: "Solid", striped: "Striped", checked: "Checked", dotted: "Dotted",
  herringbone: "Herringbone", houndstooth: "Houndstooth", floral: "Floral",
  paisley: "Paisley", printed: "Printed", other: "Other pattern",
};
export function normalizeGarmentPattern(value: unknown): GarmentPattern | undefined {
  return typeof value === "string" && (GARMENT_PATTERNS as readonly string[]).includes(value)
    ? value as GarmentPattern : undefined;
}
export interface ImportedProduct {
  name: string;
  brand: string;
  category?: string;
  colors: string[];
  pattern?: GarmentPattern;
  sourceUrl: string;
  image: { contentType: string; base64: string } | null;
}

export interface ClothingItem {
  id: string;
  name: string;
  category: ClothingCategory;
  color: string;
  extraColors?: string[];
  pattern?: GarmentPattern;
}
