// The complete Zalando article includes its colour. Size is navigation only.
// This pure helper is mirrored in shared and Edge; no fetching or release grant.
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
const size=/^(?:[1-9]\d{0,2}(?:\.5)?|XS|S|M|L|XL|XXS|XXL|XXXL|[2-6]XL)$/i;
const belgian=(u:URL)=>["zalando.be","www.zalando.be","fr.zalando.be"].includes(u.hostname);
export function zalandoArticleSku(url:URL):string|null{
  if(url.protocol!=="https:"||url.username||url.password||url.port||
    !(url.hostname==="fr.zalando.be"||/^(?:www\.)?zalando\.(?:be|nl|de|fr|com)$/.test(url.hostname)))return null;
  return url.pathname.match(/^\/[a-z0-9][a-z0-9-]{2,220}-([a-z0-9]{9}-[a-z0-9]{3})\.html$/i)?.[1]?.toUpperCase()??null;
}
export function zalandoSizeNavigation(url:URL,key:string):boolean{
  return !!zalandoArticleSku(url)&&key==="size"&&url.searchParams.getAll(key).length===1&&size.test(url.searchParams.get(key)??"");
}
// Do not silently drop contradictory, duplicate or unrecognised Belgian
// selectors in a saved link or accept them as exact structured product proof.
export function invalidBelgianZalandoSelection(url:URL):boolean{
  if(!belgian(url)||!zalandoArticleSku(url))return false;
  const keys:string[]=[];url.searchParams.forEach((_value,key)=>keys.push(key));
  return keys.some(key=>!tracking.test(key)&&!zalandoSizeNavigation(url,key));
}
// A few individually observed Belgian pages have misleading category words
// in their slug. These editable hints are keyed by complete published SKU,
// never by a generic prefix or unverified colour code.
const known:Readonly<Record<string,{name:string;brand:string;category:"Polo shirts"}>>=Object.freeze({
  "PO222P0LK-A11":{name:"Custom slim fit mesh long sleeve polo shirt",brand:"Polo Ralph Lauren",category:"Polo shirts"},
  "PO222P0MB-K11":{name:"Long sleeve polo shirt",brand:"Polo Ralph Lauren",category:"Polo shirts"},
});
export function zalandoKnownLocalArticle(url:URL):{name:string;brand:string;category:"Polo shirts"}|null{
  const sku=zalandoArticleSku(url);
  if(!belgian(url)||url.hash||!sku||invalidBelgianZalandoSelection(url))return null;
  return known[sku]??null;
}
