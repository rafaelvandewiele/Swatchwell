// Zalando product titles often start with the brand and finish with the
// catalogue category. Prefer a specific category phrase nearest the end;
// do not classify a brand such as Polo Ralph Lauren as a garment type.
// This pure module is mirrored in shared and the standalone Edge bundle.
export type ZalandoCategory = "Shirts"|"T-shirts"|"Polo shirts"|"Sweaters"|"Trousers"|"Outerwear"|"Shoes"|"Accessories";
const categories:readonly [string,ZalandoCategory][]=[
  ["polo shirts?|poloshirts?|polohemden?|polos|polo(?=$| (?:navy|marine|dark|light|black|white|blue|green|red|grey|gray|beige|zwart|wit|blauw|noir|blanc|bleu|schwarz|weiss|blau)\\b)", "Polo shirts"],
  ["t shirts?|tshirts?|tees?|longsleeves?|long sleeve t shirts?|camisetas?|magliett[ae]", "T-shirts"],
  ["sweaters?|sweatshirts?|hoodies?|pullovers?|jumpers?|cardigans?|knitwear|rollneck|turtleneck|(?:baby|kinder)?trui(?:en)?|pulls?|strickjacke|gilets?|maglion[ei]|felp[ae]|sudaderas?|jerseys?", "Sweaters"],
  ["trousers?|pants|chinos?|jeans|shorts|broeken?|broek|pantalons?|pantaloni|pantalones|hosen?|bermudas?|trainingsbroek(?:en)?|sportbroek(?:en)?", "Trousers"],
  ["outerwear|blazers?|jackets?|coats?|overcoats?|parkas?|jassen?|jas|mantels?|manteaux?|vestes?|jacken?|sakko|surchemises?|overshirts?|giacch[ae]|cappott[oi]|chaquetas?|abrigos?|trainingsvest(?:en)?|trainingsjack(?:en)?|track jackets?|bomberjack(?:s|en)?|spijkerjas(?:sen)?|tussenjas(?:sen)?|regenjas(?:sen)?", "Outerwear"],
  ["sneakers?(?: laag| hoog)?|shoes?|loafers?|boots?|trainers?|(?:hardloop)?schoenen|chaussures|baskets?(?: basses?| hautes?)|schuhe|stiefel|scarpe|mocassini|zapatos|zapatillas|sandal(?:en|s)?|laarzen|pantoffels?|sloffen|instappers?|muiltjes?|clogs?|veterboots?|bootschoenen|mocassins?|pantoufles?|chaussons?|slippers?", "Shoes"],
  ["socks?|sokken|chaussettes|socken|ties?|belts?|scarves|scarf|hats?|caps?|bags?|accessories|accessoires|pet(?:ten)?|hoed(?:en)?|muts(?:en)?|casquettes?|bonnets?|stropdas|sjaal|riem|heuptas(?:sen)?|tassen?|handtas(?:sen)?|cravate|echarpe|ceinture|gurtel", "Accessories"],
  ["shirts?|hemden?|hemd|overhemden?|overhemd|jeanshemden?|chemises?|hemdbluse|blouses?|camici[ae]|camisas?", "Shirts"],
];
export function zalandoCategoryHint(value:string):ZalandoCategory|undefined{
  const text=value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[-_/]+/g," ").replace(/\s+/g," ").trim();
  if(text==="polo")return "Polo shirts";
  let best:{category:ZalandoCategory;end:number;length:number}|undefined;
  for(const [expression,category] of categories){
    const rule=new RegExp("\\b(?:"+expression+")\\b","g");
    for(const match of text.matchAll(rule)){
      const end=match.index!+match[0].length;
      if(!best||end>best.end||end===best.end&&match[0].length>best.length)best={category,end,length:match[0].length};
    }
  }
  return best?.category;
}
