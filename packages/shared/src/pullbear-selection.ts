// Public links cited by independent publishers use a product suffix -lNNNNNNNN
// with cS and pelement selectors. Keep those selectors opaque; the observed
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
export function pullbearInvalidSelection(page:URL):boolean{
  if(!pullbearHost(page))return false;
  const keys=[...page.searchParams.keys()];
  const colours=keys.filter(key=>key.toLowerCase()==="cs");
  const elements=keys.filter(key=>key.toLowerCase()==="pelement");
  if(!pullbearProductRoute(page))return colours.length>0;
  if(colours.length>1||colours.some(key=>key!=="cS"||!/^\d{3}$/.test(page.searchParams.get(key)??"")))return true;
  if(elements.length>1||elements.some(key=>key!=="pelement"||!/^[1-9]\d{0,11}$/.test(page.searchParams.get(key)??"")))return true;
  // Do not accept an additional competing generic variant selector alongside
  // the documented opaque selectors. Unrelated tracking keys remain handled
  // by the existing request and stored-source normalizers.
  return (colours.length>0||elements.length>0)&&keys.some(key=>/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key));
}
export function pullbearColourParameter(page:URL,key:string):boolean{
  return key==="cS"&&!!pullbearProductRoute(page)&&!pullbearInvalidSelection(page)&&page.searchParams.has(key);
}
