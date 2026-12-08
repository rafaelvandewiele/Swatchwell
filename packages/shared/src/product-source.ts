// An optional source reference for manual or automatic wardrobe entry.
// This function does not fetch the link and is not a server-side allowlist.
export function normalizeProductSourceUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const source = new URL(value.trim());
    if (source.protocol !== "https:" || source.username || source.password || source.port) return null;
    const keys: string[] = [];
    source.searchParams.forEach((_value,key) => keys.push(key));
    for (const key of keys) {
      if (!/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)) source.searchParams.delete(key);
    }
    source.hash = "";
    return source.href;
  } catch { return null; }
}


// Native automatic imports must not silently switch a product variant.
// Retain known product selectors and strip only well-known marketing tags;
// unknown selectors, credentials and opaque/sensitive query values fail closed.
// Manual link retention can still use normalizeProductSourceUrl.
export function normalizePrivateImportRequestUrl(value: unknown): string | null {
  if(typeof value!=="string"||value.length>2048)return null;
  try {
    const url=new URL(value.trim());
    if(url.protocol!=="https:"||url.username||url.password||url.port||
       url.hash&&url.hash!=="#"||/%(?:2f|5c|00|2e)/i.test(url.pathname))return null;
    const keys:string[]=[];
    url.searchParams.forEach((_value,key)=>keys.push(key));
    const selectors=new Set<string>();
    for(const key of keys){
      if(/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key)){
        url.searchParams.delete(key);continue;
      }
      const normalizedKey=key.toLowerCase();
      if(selectors.has(normalizedKey))return null;
      selectors.add(normalizedKey);
      if(!/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)||
         url.searchParams.getAll(key).length!==1||
         !/^[a-z0-9._ -]{1,100}$/i.test(url.searchParams.get(key)??""))return null;
    }
    url.hash="";
    return url.href;
  }catch{return null;}
}

// A canonical www/non-www or trailing-slash redirect must not make a retry
// look like a different garment. Exact product selectors still matter.
export function sameProductSourceUrl(a:unknown,b:unknown):boolean {
  const x=normalizeProductSourceUrl(a),y=normalizeProductSourceUrl(b);
  if(!x||!y)return false;
  const left=new URL(x),right=new URL(y);
  const canonical=(url:URL)=>{
    const query=new URLSearchParams(url.search);query.sort();
    return url.hostname.replace(/^www\./,"")+url.pathname.replace(/\/$/,"")+"?"+query.toString();
  };
  return canonical(left)===canonical(right);
}
