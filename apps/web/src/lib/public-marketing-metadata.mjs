// Only these public marketing paths receive social metadata and a build-time
// HTML entry. Never derive any metadata from a query string, account, token,
// wardrobe content or the current hostname.
const origin="https://swatchwell.app";
const image=origin+"/style-editorial.jpg";
const locales={en:"en_GB",nl:"nl_BE",fr:"fr_BE",de:"de_DE"};
const entries={
  "/":{
    en:["Swatchwell — Tomorrow's outfit starts today.","Organise your wardrobe, discover your personal colours and build outfits from the clothes you already own."],
    nl:["Swatchwell — De outfit van morgen begint vandaag.","Organiseer je kledingkast, ontdek je persoonlijke kleuren en stel outfits samen met de kleding die je al hebt."],
    fr:["Swatchwell — La tenue de demain commence aujourd’hui.","Organisez votre garde-robe, découvrez vos couleurs personnelles et composez des tenues avec les vêtements que vous possédez déjà."],
    de:["Swatchwell — Das Outfit von morgen beginnt heute.","Organisiere deinen Kleiderschrank, entdecke deine persönlichen Farben und kombiniere die Kleidung, die du bereits besitzt."]
  },
  "/product":{
    en:["Product — Swatchwell","Explore your digital wardrobe, personal colour analysis and outfit combinations, together in one styling workspace."],
    nl:["Product — Swatchwell","Ontdek je digitale kledingkast, persoonlijke kleuranalyse en outfitcombinaties in één stylingomgeving."],
    fr:["Produit — Swatchwell","Découvrez votre garde-robe numérique, votre analyse de couleurs et vos combinaisons de tenues dans un même espace."],
    de:["Produkt — Swatchwell","Entdecke deinen digitalen Kleiderschrank, deine Farbanalyse und deine Outfitkombinationen an einem Ort."]
  },
  "/solutions":{
    en:["Solutions — Swatchwell","Discover practical ways to combine your own clothes, make considered purchases and plan what to wear."],
    nl:["Oplossingen — Swatchwell","Ontdek praktische manieren om je eigen kleding te combineren, bewuster te kopen en je outfits te plannen."],
    fr:["Solutions — Swatchwell","Découvrez comment combiner vos vêtements, acheter avec discernement et préparer vos tenues."],
    de:["Lösungen — Swatchwell","Entdecke, wie du deine Kleidung kombinierst, bewusster einkaufst und deine Outfits planst."]
  },
  "/resources":{
    en:["Resources — Swatchwell","Find practical guides and answers to common questions about your wardrobe, colours and outfits."],
    nl:["Informatie — Swatchwell","Vind praktische uitleg en antwoorden op veelgestelde vragen over je kledingkast, kleuren en outfits."],
    fr:["Ressources — Swatchwell","Retrouvez des guides pratiques et des réponses à vos questions sur votre garde-robe, vos couleurs et vos tenues."],
    de:["Ressourcen — Swatchwell","Finde praktische Anleitungen und Antworten auf Fragen zu Kleiderschrank, Farben und Outfits."]
  },
  "/pricing":{
    en:["Pricing — Swatchwell","Compare the Free and Premium feature sets and check the current availability and subscription information on Swatchwell."],
    nl:["Prijzen — Swatchwell","Vergelijk de gratis en Premium-functies en bekijk de actuele beschikbaarheid en abonnementsinformatie."],
    fr:["Tarifs — Swatchwell","Comparez les fonctionnalités gratuites et Premium, leur disponibilité et les informations sur les abonnements."],
    de:["Preise — Swatchwell","Vergleiche die kostenlosen und Premium-Funktionen sowie die aktuelle Verfügbarkeit und Abonnementinformationen."]
  }
};
export const MARKETING_PATHS=Object.freeze(Object.keys(entries));
export function publicMarketingMetadata(path,language="en"){
  if(!Object.hasOwn(entries,path))return null;
  const lang=Object.hasOwn(locales,language)?language:"en";
  const [title,description]=entries[path][lang];
  return {title,description,url:origin+path,image,locale:locales[lang]};
}
const keys=[
  ["name","description"],["property","og:type"],["property","og:site_name"],
  ["property","og:title"],["property","og:description"],["property","og:url"],
  ["property","og:image"],["property","og:image:alt"],["property","og:locale"],
  ["name","twitter:card"],["name","twitter:title"],["name","twitter:description"],
  ["name","twitter:image"],["name","twitter:image:alt"],
];
function values(meta){
  return [meta.description,"website","Swatchwell",meta.title,meta.description,meta.url,meta.image,
    "Swatchwell editorial wardrobe image",meta.locale,"summary_large_image",meta.title,meta.description,meta.image,"Swatchwell editorial wardrobe image"];
}
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function attribute(tag,name){
  for(const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)){
    if(match[1].toLowerCase()===name)return match[2]??match[3];
  }
  return undefined;
}
function controlledMeta(tag){
  return keys.some(([attr,key])=>attribute(tag,attr)===key);
}
export function renderPublicMarketingHtml(html,path){
  const meta=publicMarketingMetadata(path);
  if(!meta)throw new Error("Not an indexable marketing route.");
  const match=html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i);
  if(!match)throw new Error("Expected an HTML head.");
  const head=match[0].replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,"")
    .replace(/<meta\b[^>]*>/gi,tag=>controlledMeta(tag)?"":tag)
    .replace(/<link\b[^>]*>/gi,tag=>attribute(tag,"rel")==="canonical"?"":tag);
  const tags=[`<title>${escapeHtml(meta.title)}</title>`,`<link rel="canonical" href="${escapeHtml(meta.url)}" />`,
    ...keys.map(([attr,key],index)=>`<meta ${attr}="${key}" content="${escapeHtml(values(meta)[index])}" />`)];
  return html.replace(match[0],head.replace(/<\/head>/i,()=>"\n    "+tags.join("\n    ")+"\n  </head>"));
}
// Client navigation may leave the public site without requesting a new HTML
// file. Remove all controlled sharing metadata on non-marketing routes, and
// restore localised values when returning. Canonical and robots are managed by App.
export function syncPublicMarketingMetadata(document,path,language="en"){
  const meta=publicMarketingMetadata(path,language);
  const content=meta?values(meta):null;
  keys.forEach(([attr,key],index)=>{
    const existing=[...document.head.querySelectorAll(`meta[${attr}="${key}"]`)];
    if(!content){existing.forEach(node=>node.remove());return;}
    const node=existing.shift()??document.createElement("meta");
    existing.forEach(duplicate=>duplicate.remove());
    node.setAttribute(attr,key);
    node.setAttribute("content",content[index]);
    if(!node.parentNode)document.head.appendChild(node);
  });
}
