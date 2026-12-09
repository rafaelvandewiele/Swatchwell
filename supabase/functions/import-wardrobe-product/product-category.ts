// Pure category inference used by the HTML and Shopify product parsers.
// Keep more specific garment types ahead of generic shirts.
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matches(text: string, expression: string) {
  return new RegExp("(?:^|[^\\p{L}\\p{N}])(?:" + expression + ")(?=$|[^\\p{L}\\p{N}])", "iu").test(text);
}
export function inferCategory(value: string) {
  const text = normalize(value);
  const rules: [string, string][] = [
    ["polo(?: shirt)?s?|poloshirts?|polohemd(?:en)?", "Polo shirts"],
    ["t[- ]?shirts?|tee(?: shirt)?s?|tshirts?|camisetas?|magliett[ae]", "T-shirts"],
    ["sweaters?|sweatshirts?|hoodies?|pullovers?|jumpers?|cardigans?|knitwear|knitted[- ]tops?|rollneck|turtleneck|(?:baby|kinder)?trui(?:en)?|vest(?:en)?|pulls?|strick|strickjacke|gilets?|maglion[ei]|maglia|maglieria|felp[ae]|sudaderas?|jerseys?", "Sweaters"],
    ["trousers?|pants|chinos?|jeans|shorts|(?:wandel|trainings|sport)?broek(?:en)?|pantalons?|pantaloni|pantalones|hose[n]?|bermudas?", "Trousers"],
    ["outerwear|blazers?|jackets?|coats?|overcoats?|parkas?|jas(?:sen)?|mantels?|vestes?|manteaux?|jacken?|sakko|surchemises?|overshirts?|giacch[ae]|giubbott[oi]|cappott[oi]|chaquetas?|abrigos?|trainingsvest(?:en)?|trainingsjack(?:en)?|overhemdjack(?:en)?|shackets?|bomberjack(?:s|en)?|spijkerjas(?:sen)?|tussenjas(?:sen)?|regenjas(?:sen)?", "Outerwear"],
    ["sneakers?|shoes?|loafers?|boots?|trainers?|schoenen|chaussures?|baskets? (?:basses?|hautes?)|schuhe|stiefel|scarpe|mocassini|zapatos|zapatillas|sandal(?:en|s)?|slippers?|flip[- ]flops?|clogs?|klompen|pantoffels?|mules|sandales?|tongs|sloffen|instappers?|muiltjes?|veterboots?|bootschoenen|mocassins?|pantoufles?|chaussons?", "Shoes"],
    ["socks?|sokken|chaussettes|socken|calzini|calcetines|ties?|scarves|scarf|belts?|hats?|caps?|bags?|accessories|stropdas|sjaal|riem|cravate|echarpe|ceinture|gurtel|cravatt[ae]|cintur[ae]|borse|cinturon", "Accessories"],
    ["shirts?|hemd(?:en)?|overhemd(?:en)?|jeanshemd(?:en)?|(?:business|freizeit|oxford|herren|flanell|popeline)hemd(?:en)?|chemises?|hemdbluse|blouses?|camici[ae]|camisas?", "Shirts"],
  ];
  return rules.find(([expression]) => matches(text, expression))?.[1];
}
