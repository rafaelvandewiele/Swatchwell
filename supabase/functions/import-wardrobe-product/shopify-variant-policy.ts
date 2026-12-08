// A bounded Shopify Product Ajax payload must establish unambiguous variant
// identities before we associate a photograph or colour with a selection.
// A missing variants field is allowed for unselected, metadata-only fixtures.
export function completeShopifyVariantList(value:unknown):boolean {
  if(value===undefined||value===null)return true;
  if(!Array.isArray(value)||value.length>250)return false;
  const ids=new Set<string>();
  for(const entry of value){
    if(!entry||typeof entry!=="object"||Array.isArray(entry))return false;
    const raw=(entry as Record<string,unknown>).id;
    const id=typeof raw==="string"?raw:typeof raw==="number"&&Number.isSafeInteger(raw)?String(raw):"";
    if(!/^[1-9]\d{0,19}$/.test(id)||ids.has(id))return false;
    ids.add(id);
  }
  return true;
}

export type ShopifyGalleryScope="none"|"proven"|"shared";

export function shopifyGalleryScope(evidence:{
  completeVariantList:boolean;
  hasSelection:boolean;
  resolvedSelection:boolean;
  selectedColor:string;
  declaredColorCount:number;
  hasColorOption:boolean;
  everyVariantHasColor:boolean;
}):ShopifyGalleryScope {
  if(!evidence.completeVariantList||evidence.hasSelection&&!evidence.resolvedSelection)return "none";
  // Without a colour label, a selected ID establishes only its own photo
  // associations. Never infer the default colour or use the parent gallery.
  if(evidence.hasSelection&&!evidence.selectedColor||evidence.declaredColorCount>1||
    evidence.hasColorOption&&!evidence.everyVariantHasColor)return "proven";
  return "shared";
}

// Some storefronts assign the same exact featured file to different sizes
// without publishing a colour option. A known size-only option permits the
// exact shared featured file, not any other sibling or parent gallery image.
export function shopifySizeOnlyOption(value:unknown):boolean{
  if(!Array.isArray(value)||value.length!==1)return false;
  const option=value[0];
  if(!option||typeof option!=="object"||Array.isArray(option))return false;
  const name=(option as Record<string,unknown>).name;
  if(typeof name!=="string")return false;
  const position=(option as Record<string,unknown>).position;
  return (position===undefined||position===1)&&/^(?:size|maat|taille|grosse|groesse|taglia|talla|tamanho)$/i.test(name.trim().normalize("NFD").replace(/\p{M}/gu,"").replace(/ß/g,"ss"));
}
