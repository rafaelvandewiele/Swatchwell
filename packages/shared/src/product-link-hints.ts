import {zalandoKnownLocalArticle} from "./zalando-link-policy.ts";
import { normalizeProductSourceUrl, normalizePrivateImportRequestUrl } from "./product-source.ts";
import { observedProductPathHint } from "./product-path-hints.ts";
import { observedModelLinkHint } from "./product-model-hints.ts";
import { zalandoCategoryHint } from "./zalando-category.ts";
import { foldProductLinkText as fold, productLinkColour as color, productLinkSuffixColour as suffixColor } from "./product-link-colour.ts";

export type ProductLinkHints = {
  sourceUrl: string;
  name: string;
  brand?: string;
  category: "Shirts"|"T-shirts"|"Polo shirts"|"Sweaters"|"Trousers"|"Outerwear"|"Shoes"|"Accessories";
  color?: string;
  pattern?: "striped"|"checked"|"dotted"|"herringbone"|"houndstooth"|"paisley";
};

// URL text is user-provided evidence, NOT a retailer response. These small,
// exact route recognisers never make requests or guess a photo URL.
const shopify:Readonly<Record<string,string>> = {
  "dstrezzed.com":"Dstrezzed", "no-excess.com":"No Excess", "scotchandsoda.com":"Scotch & Soda",
  "armedangels.com":"ARMEDANGELS", "colorfulstandard.com":"Colorful Standard",
  "portugueseflannel.com":"Portuguese Flannel", "amiparis.com":"AMI Paris",
  "danjohn.com":"Dan John", "bellerose.com":"Bellerose", "arte-antwerp.com":"Arte Antwerp",
  "lesdeux.com":"Les Deux", "stateofart.com":"State of Art", "stateofart.be":"State of Art", "zeb.be":""
};
const categories:readonly [RegExp,ProductLinkHints["category"]][]=[
  [/\b(?:polo(?: shirts?)?|poloshirts?|polos?)\b/i,"Polo shirts"],
  [/\b(?:t shirts?|tshirts?|tees?|camisetas?)\b/i,"T-shirts"],
  [/\b(?:sweaters?|sweatshirts?|hoodies?|jumpers?|pullovers?|cardigans?|knitted tops?|knitwear|(?:baby|kinder)?trui(?:en)?|pulls?|strickjacke|rollneck|turtleneck)\b/i,"Sweaters"],
  [/\b(?:trousers?|pants|chinos?|jeans?|shorts|(?:wandel|trainings|sport)?broek(?:en)?|pantalons?|hosen?)\b/i,"Trousers"],
  [/\b(?:blazers?|jackets?|coats?|overcoats?|parkas?|overshirts?|(?:bomber|spijker|tussen|regen|trainings)?jas(?:sen)?|trainingsvest(?:en)?|trainingsjack(?:en)?|mantels?|manteaux?|vestes?|jacken?)\b/i,"Outerwear"],
  [/\b(?:sneakers?|shoes?|loafers?|boots?|trainers?|(?:heren|dames|kinder|sport|hardloop|voetbal|basketbal|wandel|trailrunning)?schoen(?:en)?|chaussures?|schuhe?|sandalen|mocassins?|muiltjes?|pantoffels?|instappers?)\b/i,"Shoes"],
  [/\b(?:ties?|belts?|scarves|scarf|hats?|caps?|socks?|(?:thermo)?sokken|stropdas|sjaal|riem)\b/i,"Accessories"],
  [/\b(?:shirts?|(?:jeans|denim|business|freizeit|oxford|herren|flanell|popeline)hemd(?:en)?|hemden?|hemd|overhemden?|overhemd|chemises?|blouses?|camisas?|camici[ae])\b/i,"Shirts"]
];
function pattern(value:string):ProductLinkHints["pattern"]{
  if(/\b(?:houndstooth|pepita|hahnentritt)\b/i.test(value))return "houndstooth";
  if(/\b(?:herringbone|visgraat|fischgrat)\b/i.test(value))return "herringbone";
  if(/\b(?:striped|stripes?|pinstripe|gestreept|strepen|streeppatroon|krijtstrepen|raye|streifen|righe)\b/i.test(value))return "striped";
  if(/\b(?:checked|check|gingham|plaid|geruit|ruit|ruitpatroon|ruitenprint|karriert|carreaux)\b/i.test(value))return "checked";
  if(/\b(?:dotted|polka dot|gestipt|gepunktet)\b/i.test(value))return "dotted";
  if(/\bpaisley\b/i.test(value))return "paisley";
  return undefined;
}
export function suggestProductFromLink(input:unknown):ProductLinkHints|null{
  const sourceUrl=normalizeProductSourceUrl(input);
  if(!sourceUrl)return null;
  const url=new URL(sourceUrl),host=url.hostname.replace(/^www\./,"");
  // A percent-encoded separator is not a trusted product route.
  if(/%2f|%5c|%00|%2e/i.test(url.pathname))return null;
  let slug:string|undefined,brand:string|undefined;
  let opaqueColour=false,articleEvidence=false,colourLabel:string|undefined;
  let categoryHint:ProductLinkHints["category"]|undefined;
  const path=url.pathname;
  const model=normalizePrivateImportRequestUrl(input)?observedModelLinkHint(url):null;
  if(model)return {sourceUrl,...model,name:model.name.charAt(0).toUpperCase()+model.name.slice(1,70)};
  const zalando=["zalando.be","fr.zalando.be","zalando.nl","zalando.de","zalando.fr","zalando.com"].includes(host);
  if(host==="fr.zalando.be"&&url.hostname!==host)return null;
  const knownZalando=zalandoKnownLocalArticle(url);
  if(knownZalando)return {sourceUrl,...knownZalando};
  if(host==="asics.com"){
    // GEL and GT numbered shoe lines are recognisable from ASICS's exact
    // article route. The numeric colour code is opaque: never guess a colour.
    const match=path.match(/^\/[a-z]{2}\/[a-z]{2}-[a-z]{2}\/(gel-[a-z0-9-]{2,90}|gt-[0-9][a-z0-9-]{1,30})\/p\/[0-9]{4}[a-z][0-9]{3}-[0-9]{3}\.html$/i);
    if(match&&normalizePrivateImportRequestUrl(input)&&!url.search)return {sourceUrl,name:match[1].toUpperCase(),brand:"ASICS",category:"Shoes"};
    return null;
  }
  if(Object.prototype.hasOwnProperty.call(shopify,host)){
    slug=path.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:collections\/[a-z0-9-]+\/)?products\/([a-z0-9-]{3,180})\/?$/i)?.[1];
    brand=shopify[host]||undefined;
    if(host==="stateofart.com"||host==="stateofart.be")slug=slug?.replace(/-\d{5}-\d{4}$/i,"");
    if(host==="zeb.be")slug=slug?.replace(/-\d{7,10}(?:-[a-z0-9-]+)?$/i,"");
    if(host==="scotchandsoda.com")slug=slug?.replace(/-\d{6}-[a-z0-9]{2,6}(?=-|$)/i,"");
  }else if(["charlestyrwhitt.com","ctshirts.com"].includes(host)){
    slug=path.match(/\/([a-z0-9-]{3,180})\/[a-z]{3}\d{4}[a-z0-9]{3}\.html$/i)?.[1];brand="Charles Tyrwhitt";
  }else if(host==="seidensticker.com"){
    slug=path.match(/^\/[a-z]{2}\/[a-z]{2}\/([a-z0-9-]{3,180})-\d{3,8}-\d{3,6}\/?$/i)?.[1];brand="Seidensticker";
  }else if(host==="suitsupply.com"){
    slug=path.match(/\/([a-z0-9-]{3,180})\/[a-z]\d{3,8}[a-z0-9]*\.html$/i)?.[1];brand="Suitsupply";
  }else if(host==="massimodutti.com"){
    slug=path.match(/\/([a-z0-9-]{3,180})-l\d{7,10}\/?$/i)?.[1];brand="Massimo Dutti";
    if(!slug){
      const hint=observedProductPathHint(url.hostname,path);
      if(hint){slug=hint.slug;opaqueColour=hint.opaqueColour===true;articleEvidence=hint.articleEvidence===true;}
    }
  }else if(host==="zara.com"){
    slug=path.match(/\/([a-z0-9-]{3,180})-p\d{6,10}\.html$/i)?.[1];brand="Zara";
  }else if(host==="pme-legend.com"){
    slug=path.match(/\/([a-z0-9-]{3,180})-[a-z]{3}\d{6,9}-\d{3,6}\/?$/i)?.[1];brand="PME Legend";
  }else if(host==="brooklyn.be"){
    slug=path.match(/\/([a-z0-9-]{3,180})-\d{8,12}-\d{2,8}\/?$/i)?.[1];
  }else if(zalando){
    slug=path.match(/^\/([a-z0-9-]{3,220})-[a-z0-9]{9}-[a-z0-9]{3}\.html$/i)?.[1];
  }else{
    const hint=observedProductPathHint(url.hostname,path);
    if(hint){slug=hint.slug;brand=hint.brand;opaqueColour=hint.opaqueColour===true;articleEvidence=hint.articleEvidence===true;colourLabel=hint.colourLabel;categoryHint=hint.category;}
  }
  if(!slug)return null;
  const words=slug.replace(/[-_/]+/g," ").trim();
  if(words.length<3||!/[a-z]/i.test(words)||/\b(?:gift card|size guide|privacy policy|terms|collection|shop all)\b/i.test(words))return null;
  const category=categoryHint??(zalando?zalandoCategoryHint(words):categories.find(([rule])=>rule.test(fold(words)))?.[1]);
  // A category-only slug is not evidence of a particular garment.
  if(!category||(!articleEvidence&&words.split(/\s+/).length<2))return null;
  const explicit:string[]=[];
  let unresolved=normalizePrivateImportRequestUrl(input)===null;
  url.searchParams.forEach((value,key)=>{
    if(/^(?:colou?r|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)){
      const match=color(value.replace(/-/g," "));
      if(match)explicit.push(match);else unresolved=true;
    }else unresolved=true; // opaque variant/sku/colour code is not a colour
  });
  const unique=[...new Set(explicit)];
  // A separately selected path colour is not interchangeable with a query
  // selector. Give a colour hint only for one unambiguous readable label.
  const guessedColor=unresolved||unique.length>1?undefined:
    colourLabel!==undefined?(!url.search?color(colourLabel):undefined):
      (opaqueColour?undefined:unique[0]??suffixColor(words,true));
  const name=words.charAt(0).toUpperCase()+words.slice(1);
  // Some shops put the selected pattern in the separate colour path rather
  // than the product title. Keep this editable hint only if both agree.
  const titlePattern=pattern(fold(words));
  const selectedPattern=colourLabel===undefined?undefined:pattern(fold(colourLabel));
  const guessedPattern=unresolved||colourLabel!==undefined&&!!url.search||
    titlePattern&&selectedPattern&&titlePattern!==selectedPattern?undefined:selectedPattern??titlePattern;
  return {sourceUrl,name:name.slice(0,70),brand,category,color:guessedColor,pattern:guessedPattern};
}
