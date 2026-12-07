/** Favourite mutations are deliberate, account-scoped add/remove operations.
 * Never write a stale array of favourites back when simply rendering a page. */
export interface FavouriteSnapshot {
  wardrobe: unknown[];
  savedOutfits: unknown[];
  updatedAt: string;
}

export interface FavouriteStore {
  read(): Promise<FavouriteSnapshot | null>;
  compareAndSwap(expectedRevision: string, savedOutfits: unknown[], newRevision: string): Promise<boolean>;
}

export interface FavouriteChange {
  outfitId: string;
  entry: unknown | null;
}

function record(value:unknown):value is Record<string,unknown> {
  return value!==null&&typeof value==="object"&&!Array.isArray(value);
}

export function favouriteId(value:unknown):string|undefined {
  return record(value)&&record(value.outfit)&&typeof value.outfit.id==="string" ? value.outfit.id : undefined;
}

export function favouriteItemIds(value:unknown):string[]|null {
  if(!record(value)||!record(value.outfit)||!Array.isArray(value.outfit.items))return null;
  const ids=value.outfit.items.map((item:unknown)=>record(item)&&typeof item.id==="string"?item.id:"");
  if(ids.length<2||ids.some(id=>!id)||new Set(ids).size!==ids.length)return null;
  return ids;
}

export function applyFavouriteChange(snapshot: FavouriteSnapshot, change:FavouriteChange):unknown[] {
  if(!Array.isArray(snapshot.savedOutfits)||!Array.isArray(snapshot.wardrobe))throw new Error("Invalid cloud style data.");
  if(!change.outfitId||(change.entry!==null&&favouriteId(change.entry)!==change.outfitId))throw new Error("Invalid favourite.");
  const others=snapshot.savedOutfits.filter(entry=>favouriteId(entry)!==change.outfitId);
  if(change.entry===null)return others;
  const ids=favouriteItemIds(change.entry);
  const owned=new Set(snapshot.wardrobe.flatMap(item=>record(item)&&typeof item.id==="string"?[item.id]:[]));
  if(!ids||ids.some(id=>!owned.has(id)))throw new Error("A garment is no longer in your wardrobe. Refresh your outfits.");
  // An add is idempotent and keeps a remote copy already saved under this ID.
  if(others.length!==snapshot.savedOutfits.length)return snapshot.savedOutfits;
  return [...snapshot.savedOutfits,change.entry];
}

export async function commitFavouriteChange(store:FavouriteStore,change:FavouriteChange):Promise<unknown[]> {
  for(let attempt=0;attempt<4;attempt++){
    const snapshot=await store.read();
    if(!snapshot)throw new Error("Your cloud wardrobe is not available.");
    const next=applyFavouriteChange(snapshot,change);
    if(next.length===snapshot.savedOutfits.length)return snapshot.savedOutfits;
    const time=Date.parse(snapshot.updatedAt);
    if(!Number.isFinite(time))throw new Error("Invalid cloud revision.");
    const revision=new Date(Math.max(Date.now(),time+1)).toISOString();
    if(await store.compareAndSwap(snapshot.updatedAt,next,revision))return next;
  }
  throw new Error("Your favourites changed on another device. Refresh and try again.");
}
