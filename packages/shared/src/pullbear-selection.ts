// Public links cited by independent publishers use a product suffix -lNNNNNNNN
// with cS or colorId and pelement selectors. Keep those selectors opaque; the observed
// route shape is not proof that a product or its gallery is still available.
function pullbearHost(page:URL):boolean{
  return page.protocol==="https:"&&!page.username&&!page.password&&!page.port&&
    ["pullandbear.com","www.pullandbear.com"].includes(page.hostname);
}
export function pullbearProductRoute(page:URL):{article:string;slug:string}|null{
  if(!pullbearHost(page)||/%(?:2f|5c|00|2e)/i.test(page.pathname))return null;
  try{
    const path=decodeURIComponent(page.pathname);
    const match=path.match(/^\/[a-z]{2}\/(?:[a-z]{2}\/)?([\p{L}\p{N}][\p{L}\p{M}\p{N}-]{1,179})-l(\d{8})\/?$/u);
    return match?{article:match[2],slug:match[1]}:null;
  }catch{return null;}
}
const isColourKey=(key:string)=>key==="cS"||key==="colorId";
export function pullbearInvalidSelection(page:URL):boolean{
  if(!pullbearHost(page))return false;
  const keys=[...page.searchParams.keys()];
  const colours=keys.filter(key=>/^(?:cs|colorid)$/i.test(key));
  const elements=keys.filter(key=>key.toLowerCase()==="pelement");
  if(!pullbearProductRoute(page))return colours.length>0;
  if(colours.length>1||colours.some(key=>!isColourKey(key)||!/^\d{3}$/.test(page.searchParams.get(key)??"")))return true;
  if(elements.length>1||elements.some(key=>key!=="pelement"||!/^[1-9]\d{0,11}$/.test(page.searchParams.get(key)??"")))return true;
  // Do not accept an additional competing generic variant selector alongside
  // the documented opaque selectors. Unrelated tracking keys remain handled
  // by the existing request and stored-source normalizers.
  return (colours.length>0||elements.length>0)&&keys.some(key=>!isColourKey(key)&&/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key));
}
export function pullbearColourParameter(page:URL,key:string):boolean{
  return isColourKey(key)&&!!pullbearProductRoute(page)&&!pullbearInvalidSelection(page)&&page.searchParams.has(key);
}
// Both documented selector spellings select a three-digit colour code.
// Do not treat different selector names as equivalent URL identity.
export function pullbearSelectedColour(page:URL):string|null{
  if(!pullbearProductRoute(page)||pullbearInvalidSelection(page))return null;
  return page.searchParams.get("cS")??page.searchParams.get("colorId");
}

// Compare a renamed descriptive slug only when the country/language, article,
// selected colour and element are all proven by the pasted URL. The article
// alone is not a season-specific identity. This is a comparison key, never a URL.
export function pullbearArticlePath(page:URL):string|null{
  const route=pullbearProductRoute(page);
  if(!route||page.hash||pullbearSelectedColour(page)===null||!page.searchParams.has("pelement"))return null;
  for(const key of page.searchParams.keys()){
    if(!isColourKey(key)&&key!=="pelement"&&!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key))return null;
  }
  const storefront=page.pathname.match(/^\/[a-z]{2}(?:\/[a-z]{2})?\//)?.[0];
  // The prefix cannot collide with an ordinary absolute URL pathname.
  return storefront?"pullbear:"+storefront+route.article:null;
}
