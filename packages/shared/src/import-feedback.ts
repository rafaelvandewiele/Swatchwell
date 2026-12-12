import type { CATALOG_RETAILER_NAMES } from "./retailer-directory";

/** Presentation only: historical QA observations, not live shop status or permission to fetch. */
export type ImportFeedbackTone = "error" | "warning" | "success" | "info";
export type ImportFeedback = { tone: ImportFeedbackTone; message: string; detail?: string };

export function importedDetailsTone(hasPhoto: boolean, hasColour: boolean, hasCategory: boolean): "success" | "warning" {
  return hasPhoto && hasColour && hasCategory ? "success" : "warning";
}

type Retailer = (typeof CATALOG_RETAILER_NAMES)[number];
const observations = {
  "blocked": [
    "adidas",
    "ARKET",
    "ASICS",
    "Brooks Brothers",
    "Carhartt",
    "Clarks",
    "Columbia",
    "COS",
    "Decathlon",
    "Diesel",
    "Fred Perry",
    "H&M",
    "Hackett London",
    "INNO",
    "Kiabi",
    "Lacoste",
    "Lee",
    "Levi's",
    "Mango",
    "New Balance",
    "Peek & Cloppenburg",
    "Primark",
    "Ralph Lauren",
    "Sarenza",
    "SNIPES",
    "Suitsupply",
    "Timberland",
    "Torfs",
    "Vans",
    "Wrangler",
    "Zalando"
  ],
  "mixed": [
    "Bel&Bo",
    "Scotch & Soda",
    "ZEB"
  ],
  "partial": [
    "ARMEDANGELS",
    "Converse",
    "Dstrezzed",
    "HEMA",
    "Jack & Jones",
    "PME Legend",
    "Portuguese Flannel"
  ],
  "sample": [
    "AMI Paris",
    "Arte Antwerp",
    "Bellerose",
    "Brooklyn",
    "Charles Tyrwhitt",
    "Colorful Standard",
    "Dan John",
    "e5",
    "No Excess",
    "Uniqlo"
  ],
  "unavailable": [
    "ABOUT YOU",
    "Birkenstock",
    "Boggi Milano",
    "Calvin Klein",
    "Carhartt WIP",
    "Cast Iron",
    "Dickies",
    "Essentiel Antwerp",
    "JD Sports",
    "Marks & Spencer",
    "Massimo Dutti",
    "Mayerline",
    "Next",
    "Paprika",
    "Replay",
    "Reserved",
    "Sinsay",
    "The North Face",
    "Tommy Hilfiger",
    "Vanguard",
    "WE Fashion",
    "Zara"
  ],
  "unverified": [
    "A.S.Adventure",
    "ASOS",
    "Bershka",
    "BOSS / HUGO",
    "C&A",
    "CKS",
    "ETERNA",
    "Foot Locker",
    "G-STAR",
    "GANT",
    "JBC",
    "Les Deux",
    "LolaLiza",
    "Marc O'Polo",
    "NAME IT",
    "Nike",
    "Notre",
    "OLYMP",
    "ONLY",
    "Patagonia",
    "PIECES",
    "Pull&Bear",
    "PUMA",
    "River Woods",
    "Seidensticker",
    "Selected",
    "State of Art",
    "Stradivarius",
    "Superdry",
    "Veritas",
    "Vero Moda",
    "VILA",
    "Xandres"
  ]
} as const satisfies Record<string, readonly Retailer[]>;
const help = {
  "blocked": "Previous checks encountered shop access restrictions. Automatic import may fail. You can still add the garment manually.",
  "mixed": "Previous checks returned mixed results. Product details or photos may be missing, depending on the item.",
  "partial": "Previous checks returned incomplete product details or photos. Review the result and fill in missing information.",
  "sample": "A previous sample imported successfully. Availability can still vary by product.",
  "unavailable": "Previous checks could not complete an import. Try a direct product link or add the garment manually.",
  "unverified": "A complete import has not yet been verified. You can try a direct product link or add the garment manually.",
  "recent": "Recent attempts were refused by this shop. Automatic import may fail; use link details or add the garment manually.",
  "asics": "Recent ASICS attempts were refused. Swatchwell may check another shop for the exact same article when available."
} as const;

export function retailerImportHelp(name: string): string {
  if (name === "ASICS") return help.asics;
  if (name === "Zalando" || name === "Lacoste") return help.recent;
  for (const [status, shops] of Object.entries(observations)) {
    if ((shops as readonly string[]).includes(name)) return help[status as keyof typeof observations];
  }
  return help.unverified;
}
