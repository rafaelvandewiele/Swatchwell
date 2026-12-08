import type { GarmentPattern, ImportedProduct } from "./index";

type DraftDetails = {
  name:string;brand:string;category:string;color:string;extraColors:string[];
  pattern:GarmentPattern|"";sourceUrl:string;
};
const sameColours=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every((colour,i)=>colour===b[i]);

/** Retain user edits made during the request and all fields missing from a partial response. */
export function mergeImportedGarmentDetails<T extends DraftDetails>(
  before:T,current:T,product:Pick<ImportedProduct,"name"|"brand"|"colors"|"pattern"|"sourceUrl">,category?:T["category"],
):T {
  const useColours=product.colors.length>0&&before.color===current.color&&sameColours(before.extraColors,current.extraColors);
  return {...current,
    name:current.name===before.name?product.name:current.name,
    brand:current.brand===before.brand&&product.brand?product.brand:current.brand,
    category:current.category===before.category&&category?category:current.category,
    color:useColours?product.colors[0]:current.color,
    extraColors:useColours?product.colors.slice(1,6):current.extraColors,
    pattern:current.pattern===before.pattern&&product.pattern?product.pattern:current.pattern,
    sourceUrl:product.sourceUrl,
  };
}
