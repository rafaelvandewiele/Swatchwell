// Local, editable hints from individually documented storefront URL routes.
// This helper never fetches a product, supplies photos, or grants import access.
export type LocalShopPathHint={slug:string;brand?:string;opaqueColour?:boolean;articleEvidence?:boolean;colourLabel?:string;category?:"Shoes"|"T-shirts"};
const nav=/^(?:account|cart|checkout|login|search|wishlist|help|contact|privacy|terms|gift-cards?|collections?|categories?|shop-all|all|sale)$/i;
const readable=(s:string)=>/^[a-z0-9][a-z0-9-]{2,180}$/i.test(s)&&!s.split('-').some(x=>nav.test(x))&&!/\b(?:gift-card|size-guide|privacy-policy|shop-all)\b/i.test(s);
export function localShopPathHint(hostname:string,path:string):LocalShopPathHint|null{
  if(path.length>500||/%(?:2f|5c|00|2e)/i.test(path))return null;
  if(hostname==='sezane.com'||hostname==='www.sezane.com'){
    // Selected colour is a distinct path component on both official lines.
    const m=path.match(/^\/eu-en\/product\/(octobre-editions\/)?([a-z0-9][a-z0-9-]{2,180})\/([a-z0-9][a-z0-9-]{1,120})\/?$/i);
    if(!m||!readable(m[2])||nav.test(m[3]))return null;
    return {slug:m[2],brand:m[1]?'Octobre Editions':'Sezane',opaqueColour:true,colourLabel:m[3].replace(/-/g,' ')};
  }
  if(hostname==='otrium.be'||hostname==='www.otrium.be'){
    // The marketplace's singular product route has no reliable brand field.
    const m=path.match(/^\/product\/([a-z0-9][a-z0-9-]{2,180})\/?$/i);
    if(!m||!readable(m[1]))return null;
    return {slug:m[1]};
  }
  if(hostname==='shop.clubbrugge.be'){
    // Only the observed River Woods garment family; no inference for other
    // football merchandise, bundles, gifts or unrelated Shopify storefronts.
    const m=path.match(/^\/products\/river-woods-(hemd(?:-[a-z0-9]{2,40}){1,5})\/?$/i);
    if(!m||!readable(m[1]))return null;
    return {slug:m[1],brand:'River Woods'};
  }
  if(hostname==='be.weekendmaxmara.com'){
    // The style portion is opaque. Only these documented article/colour
    // routes have a known category; never classify arbitrary WE codes.
    const m=path.match(/^\/p-(we\d{13})-([a-z0-9]+)-([a-z0-9-]+)\/?$/i);
    if(!m)return null;
    const known:Readonly<Record<string,{model:string;colour:string;name:string}>>={
      we5946036206006:{model:'wkdmultie',colour:'dark-grey',name:'Stretch viscose jersey T-shirt'},
      we5116026306001:{model:'wkilegume',colour:'optical-white',name:'Silk crepe de Chine shirt'},
      we5116056106025:{model:'wkdonore',colour:'green',name:'Striped poplin boxy shirt'},
    };
    const item=known[m[1].toLowerCase()];
    if(!item||item.model!==m[2].toLowerCase()||item.colour!==m[3].toLowerCase())return null;
    return {slug:item.name,brand:'Weekend Max Mara',opaqueColour:true,articleEvidence:true,colourLabel:m[3].replace(/-/g,' ')};
  }
  return null;
}
