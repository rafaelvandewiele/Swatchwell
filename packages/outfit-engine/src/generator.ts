import type {
  ClothingCategory,
  ClothingItem,
} from "@swatchwell/shared";
import type { ColorSeason } from "@swatchwell/color-engine";

import {
  analyzeOutfitHarmony,
  createOutfitHarmonyAnalyzer,
  type OutfitHarmonyResult,
} from "./index";

export interface OutfitGeneratorOptions {
  season?: ColorSeason;
  limit?: number;
  includeJackets?: boolean;
  includeAccessories?: boolean;
  /** Requires a sweater, one shirt/T-shirt/polo, trousers and shoes. */
  requireCompleteLayers?: boolean;
  /** Restrict generation to outfits containing this exact item before applying the candidate cap. */
  requiredItemId?: string;
  /** Sample and shortlist distinct top/trouser pairs before optional layer variants. */
  preferDistinctBasePairs?: boolean;
  /** Cover optional layer combinations before any one shape exhausts the candidate budget. */
  coverLayerCombinations?: boolean;
  /** Optional preference affects selection, not the displayed harmony score. */
  rankingBonus?: (outfit: OutfitRecommendation) => number;
}

export interface OutfitRecommendation {
  id: string;
  items: ClothingItem[];
  score: number;
  rating: OutfitHarmonyResult["rating"];
  harmony: OutfitHarmonyResult;
  explanation: string[];
}

const BASE_TOP_CATEGORIES: ClothingCategory[] = [
  "shirt",
  "tshirt",
  "polo",
];

/** All wardrobe tops are eligible, whether imported or added manually. */
export function isBaseTop(item: Pick<ClothingItem, "category">): boolean {
  return BASE_TOP_CATEGORIES.includes(item.category);
}

export function isCompleteLayeredOutfit(items: readonly ClothingItem[]): boolean {
  return items.filter(isBaseTop).length === 1 &&
    ["sweater", "pants", "shoes"].every(category => items.some(item => item.category === category));
}

// A small classic-style preference influences ranking, not the displayed
// colour/pattern/season compatibility score. A >3-point harmony difference
// still outweighs the preference, and occasion/rotation rules can override it.
export const SHIRT_RANKING_BONUS = 3;
export function getOutfitRankingScore(outfit: Pick<OutfitRecommendation, "score" | "items">): number {
  return outfit.score + (outfit.items.some(item => item.category === "shirt") ? SHIRT_RANKING_BONUS : 0);
}

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const MAX_CANDIDATES = 5000;

function validateWardrobe(items: ClothingItem[]): void {
  if (!Array.isArray(items)) {
    throw new TypeError("Wardrobe must be an array.");
  }

  const ids = new Set<string>();

  for (const item of items) {
    if (
      !item ||
      typeof item.id !== "string" ||
      item.id.trim().length === 0 ||
      typeof item.name !== "string" ||
      item.name.trim().length === 0 ||
      typeof item.category !== "string" ||
      typeof item.color !== "string"
    ) {
      throw new TypeError(
        "Every clothing item must have a valid ID, name, category and color.",
      );
    }

    if (ids.has(item.id)) {
      throw new RangeError("Wardrobe item IDs must be unique.");
    }

    ids.add(item.id);

    if (
      item.extraColors !== undefined &&
      (!Array.isArray(item.extraColors) ||
        !item.extraColors.every((color) => typeof color === "string"))
    ) {
      throw new TypeError("Extra colors must be an array of strings.");
    }
  }
}

function validateOptions(options: OutfitGeneratorOptions): number {
  const limit = options.limit ?? DEFAULT_LIMIT;

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new RangeError(
      `Limit must be an integer between 1 and ${MAX_LIMIT}.`,
    );
  }

  return limit;
}

function buildOutfitRecommendation(
  items: ClothingItem[],
  season: ColorSeason | undefined,
  analyze: typeof analyzeOutfitHarmony,
): OutfitRecommendation {
  const harmony = analyze(
    items.map((item) => ({
      id: item.id,
      name: item.name,
      color: item.color,
      ...(item.pattern ? { pattern: item.pattern } : {}),
      ...(item.extraColors?.length
        ? { extraColors: item.extraColors }
        : {}),
    })),
    season,
  );

  const explanation = [...harmony.recommendations];

  if (harmony.seasonalCompatibility !== undefined) {
    explanation.push(
      `Seasonal palette compatibility: ${harmony.seasonalCompatibility}/100.`,
    );
  }

  return {
    id: items.map((item) => item.id).sort().join("-"),
    items,
    score: harmony.score,
    rating: harmony.rating,
    harmony,
    explanation,
  };
}

export function createOutfitRecommendation(
  items: ClothingItem[],
  season?: ColorSeason,
): OutfitRecommendation {
  return buildOutfitRecommendation(items, season, analyzeOutfitHarmony);
}

function collectOutfitCandidates(
  wardrobe: ClothingItem[],
  options: OutfitGeneratorOptions,
): OutfitRecommendation[] {

  const required = options.requiredItemId === undefined ? undefined : wardrobe.find(item => item.id === options.requiredItemId);
  if (options.requiredItemId !== undefined && !required) return [];
  if (required?.category === "jacket" && (options.includeJackets === false || options.requireCompleteLayers)) return [];
  if (required?.category === "accessory" && (options.includeAccessories === false || options.requireCompleteLayers)) return [];
  if (required && !isBaseTop(required) && !["pants","shoes","sweater","jacket","accessory"].includes(required.category)) return [];
  const baseTops = required && isBaseTop(required) ? [required] : wardrobe.filter(isBaseTop);

  const sweaters = required?.category === "sweater" ? [required] : wardrobe.filter(
    (item) => item.category === "sweater",
  );

  const pants = required?.category === "pants" ? [required] : wardrobe.filter(
    (item) => item.category === "pants",
  );

  const shoes = required?.category === "shoes" ? [required] : wardrobe.filter(
    (item) => item.category === "shoes",
  );

  const jackets =
    options.includeJackets === false
      ? []
      : wardrobe.filter((item) => item.category === "jacket");

  const accessories =
    options.includeAccessories === false
      ? []
      : wardrobe.filter((item) => item.category === "accessory");

  if (baseTops.length === 0 || pants.length === 0 || (options.requireCompleteLayers && (sweaters.length === 0 || shoes.length === 0))) {
    return [];
  }

  const shoeOptions: Array<ClothingItem | undefined> =
    options.requireCompleteLayers ? shoes : shoes.length > 0 ? shoes : [undefined];

  const sweaterOptions: Array<ClothingItem | undefined> =
    options.requireCompleteLayers || required?.category === "sweater" ? sweaters : [undefined, ...sweaters];

  const jacketOptions: Array<ClothingItem | undefined> =
    required?.category === "jacket" ? [required] : options.requireCompleteLayers ? [undefined] : [undefined, ...jackets];

  const accessoryOptions: Array<ClothingItem | undefined> =
    required?.category === "accessory" ? [required] : options.requireCompleteLayers ? [undefined] : [undefined, ...accessories];

  const recommendations: OutfitRecommendation[] = [];
  const seen = new Set<string>();
  const analyze = createOutfitHarmonyAnalyzer();

  const consider = (pieces: Array<ClothingItem | undefined>): boolean => {
    const outfit = pieces.filter((item): item is ClothingItem => item !== undefined);
    const id = outfit.map((item) => item.id).sort().join("-");
    if (!seen.has(id)) {
      seen.add(id);
      recommendations.push(buildOutfitRecommendation(outfit, options.season, analyze));
    }
    return recommendations.length >= MAX_CANDIDATES;
  };

  if (options.coverLayerCombinations) {
    // Divide optional garments into absent/present buckets. Cycle through
    // their at most eight shapes so a large accessory gallery cannot use
    // the whole budget before jackets or sweaters are considered. Shoes
    // vary in the inner loop to expose activity-specific footwear early.
    type Choice = ClothingItem | undefined;
    const byPresence = (choices: Choice[]): Choice[][] =>
      [choices.filter(item => item === undefined), choices.filter(item => item !== undefined)].filter(group => group.length > 0);
    function* shape(sweaterGroup: Choice[], jacketGroup: Choice[], accessoryGroup: Choice[]): Generator<Choice[]> {
      for (const accessory of accessoryGroup) {
        for (const jacket of jacketGroup) {
          for (const sweater of sweaterGroup) {
            for (const bottom of pants) {
              for (const top of baseTops) {
                for (const shoe of shoeOptions) yield [top, bottom, shoe, sweater, jacket, accessory];
              }
            }
          }
        }
      }
    }
    let streams: Generator<Choice[]>[] = [];
    for (const sweaterGroup of byPresence(sweaterOptions)) {
      for (const jacketGroup of byPresence(jacketOptions)) {
        for (const accessoryGroup of byPresence(accessoryOptions)) {
          streams.push(shape(sweaterGroup, jacketGroup, accessoryGroup));
        }
      }
    }
    while (streams.length > 0) {
      const remaining: Generator<Choice[]>[] = [];
      for (const stream of streams) {
        const next = stream.next();
        if (next.done) continue;
        if (consider(next.value)) return recommendations;
        remaining.push(stream);
      }
      streams = remaining;
    }
  } else if (options.preferDistinctBasePairs) {
    // Shopping previews need different owned basics even when thousands of
    // optional-layer variants would exhaust the budget for the first trousers.
    candidateLoop: for (const shoe of shoeOptions) {
      for (const sweater of sweaterOptions) {
        for (const jacket of jacketOptions) {
          for (const accessory of accessoryOptions) {
            for (const bottom of pants) {
              for (const top of baseTops) {
                if (consider([top, bottom, shoe, sweater, jacket, accessory])) break candidateLoop;
              }
            }
          }
        }
      }
    }
  } else {
    // Preserve the ordinary generator's ordering and bounded candidate set.
    candidateLoop: for (const bottom of pants) {
      for (const shoe of shoeOptions) {
        for (const sweater of sweaterOptions) {
          for (const jacket of jacketOptions) {
            for (const accessory of accessoryOptions) {
              for (const top of baseTops) {
                if (consider([top, bottom, shoe, sweater, jacket, accessory])) break candidateLoop;
              }
            }
          }
        }
      }
    }
  }

  return recommendations;
}

function rankOutfitCandidates(
  recommendations: readonly OutfitRecommendation[],
  limit: number,
  rankingBonus?: OutfitGeneratorOptions["rankingBonus"],
  preferDistinctBasePairs = false,
): OutfitRecommendation[] {
  const ranked = recommendations.map(outfit => {
    const bonus = rankingBonus?.(outfit) ?? 0;
    return { outfit, rank: getOutfitRankingScore(outfit) + (Number.isFinite(bonus) ? bonus : 0) };
  });
  const ordered = ranked
    .sort((first, second) => second.rank - first.rank ||
      second.outfit.score - first.outfit.score ||
      first.outfit.id.localeCompare(second.outfit.id))
    .map(entry => entry.outfit);
  if (!preferDistinctBasePairs) return ordered.slice(0, limit);

  // Select the best evaluated outfit for each distinct base pair before
  // filling any remaining slots with the highest-ranked unused outfits.
  const selected: OutfitRecommendation[] = [];
  const selectedIds = new Set<string>();
  const bases = new Set<string>();
  for (const outfit of ordered) {
    const base = JSON.stringify(outfit.items.filter(item => isBaseTop(item) || item.category === "pants").map(item => item.id).sort());
    if (bases.has(base)) continue;
    bases.add(base);
    selected.push(outfit);
    selectedIds.add(outfit.id);
    if (selected.length === limit) return selected;
  }
  for (const outfit of ordered) {
    if (selectedIds.has(outfit.id)) continue;
    selected.push(outfit);
    if (selected.length === limit) break;
  }
  return selected;
}

/** Rank up to four contexts over the same bounded harmony calculation.
 * Ranking bonuses never change the displayed harmony score. */
export function generateOutfitPools(
  wardrobe: ClothingItem[],
  options: Omit<OutfitGeneratorOptions, "rankingBonus">,
  rankingBonuses: readonly OutfitGeneratorOptions["rankingBonus"][],
): OutfitRecommendation[][] {
  validateWardrobe(wardrobe);
  const limit = validateOptions(options);
  if (rankingBonuses.length < 1 || rankingBonuses.length > 4) {
    throw new RangeError("Expected between one and four ranking contexts.");
  }
  const candidates = collectOutfitCandidates(wardrobe, options);
  return rankingBonuses.map(bonus => rankOutfitCandidates(candidates, limit, bonus, options.preferDistinctBasePairs));
}

export function generateOutfits(
  wardrobe: ClothingItem[],
  options: OutfitGeneratorOptions = {},
): OutfitRecommendation[] {
  return generateOutfitPools(wardrobe, options, [options.rankingBonus])[0];
}
