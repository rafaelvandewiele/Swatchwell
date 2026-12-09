// A URL colour label is a hint, not a measured colour or a retailer response.
const colors:readonly [RegExp,string][]=[
  [/^(?:navy(?: blue)?|marine(?: blue| blauw)?|donkerblauw|bleu marine|dunkelblau|tiefblau|dark blue|bleu fonce)$/i,"#172D50"],
  [/^(?:light blue|sky blue|lichtblauw|bleu clair|hellblau)$/i,"#A9C9E9"],
  [/^(?:olive(?: green)?|olijfgroen|vert olive|olivgrun)$/i,"#687348"],
  [/^(?:dark green|donkergroen|vert fonce|dunkelgrun)$/i,"#244A36"],
  [/^(?:dark brown|donkerbruin|brun fonce|dunkelbraun)$/i,"#4D372A"],
  [/^(?:off[- ]white|ecru|ivory|ivoor|elfenbein|cream|creme|broken white|gebroken wit|panna|avorio|marfil|eggnog)$/i,"#F2EBDD"],
  [/^(?:burgundy|bordeaux|wine red|wijnrood|weinrot)$/i,"#762C41"],
  [/^(?:white|wit|blanc|weiss)$/i,"#FFFFFF"],
  [/^(?:black|zwart|noir|schwarz)$/i,"#171717"],
  [/^(?:blue|blauw|bleu|blau)$/i,"#416A9B"],
  [/^(?:green|groen|vert|grun)$/i,"#477653"],
  [/^(?:beige|sand|zand|sable)$/i,"#D8C5A8"],
  [/^(?:brown|bruin|brun|braun)$/i,"#79573E"],
  [/^(?:grey|gray|grijs|gris|grau)$/i,"#8B8D91"],
  [/^(?:red|rood|rouge|rot)$/i,"#A63D40"],
  [/^(?:pink|roze|rose|rosa)$/i,"#D9A2B0"]
];
export function foldProductLinkText(value:string){return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
export function productLinkColour(value:string){return colors.find(([rule])=>rule.test(foldProductLinkText(value)))?.[1];}
export function productLinkSuffixColour(value:string,rejectMultiple=false):string|undefined{
  const words=value.split(/\s+/);
  // Longest match first: off white, dark blue and wine red are single labels.
  for(let n=Math.min(3,words.length-1);n>0;n--){
    const result=productLinkColour(words.slice(-n).join(" "));
    if(!result)continue;
    // Zalando publishes composite colour suffixes, e.g. black-white. This
    // API can return just one colour; do not silently reduce them to white.
    if(rejectMultiple){
      const prefix=words.slice(0,-n);
      if(/^(?:and|en|et|und)$/i.test(prefix.at(-1)??""))prefix.pop();
      for(let k=Math.min(3,prefix.length-1);k>0;k--){
        if(productLinkColour(prefix.slice(-k).join(" ")))return undefined;
      }
    }
    return result;
  }
  return undefined;
}
