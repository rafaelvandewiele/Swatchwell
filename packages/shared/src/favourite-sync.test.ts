import {describe,it,expect,vi} from "vitest";
import {applyFavouriteChange,commitFavouriteChange,type FavouriteSnapshot,type FavouriteStore} from "./favourite-sync";
const wardrobe=[{id:"shirt"},{id:"pants"},{id:"shoes"}];
const first={outfit:{id:"first",items:[wardrobe[0],wardrobe[1]]}};
const second={outfit:{id:"second",items:[wardrobe[1],wardrobe[2]]}};
const snapshot=(savedOutfits:unknown[],items:unknown[]=wardrobe):FavouriteSnapshot=>({wardrobe:items,savedOutfits,updatedAt:"2026-12-06T21:00:00Z"});
describe("cross-origin favourites",()=>{
  it("adds a favourite without discarding unrelated or legacy entries",()=>{
    expect(applyFavouriteChange(snapshot([first,{legacy:true}]),{outfitId:"second",entry:second})).toEqual([first,{legacy:true},second]);
  });
  it("removes only the requested favourite",()=>{
    expect(applyFavouriteChange(snapshot([first,second]),{outfitId:"first",entry:null})).toEqual([second]);
  });
  it("keeps a concurrently saved entry and makes add/remove idempotent",()=>{
    expect(applyFavouriteChange(snapshot([first]),{outfitId:"first",entry:first})).toEqual([first]);
    expect(applyFavouriteChange(snapshot([second]),{outfitId:"first",entry:null})).toEqual([second]);
  });
  it("rejects unknown, deleted or duplicate garment IDs when saving",()=>{
    expect(()=>applyFavouriteChange(snapshot([],wardrobe.slice(1)),{outfitId:"first",entry:first})).toThrow();
    expect(()=>applyFavouriteChange(snapshot([]),{outfitId:"first",entry:{outfit:{id:"first",items:[wardrobe[0],wardrobe[0]]}}})).toThrow();
    expect(()=>applyFavouriteChange(snapshot([]),{outfitId:"other",entry:first})).toThrow();
  });
  it("re-reads a conflicting revision and preserves the other device's addition",async()=>{
    const store:FavouriteStore={read:vi.fn().mockResolvedValueOnce(snapshot([])).mockResolvedValueOnce(snapshot([first])),compareAndSwap:vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)};
    expect(await commitFavouriteChange(store,{outfitId:"second",entry:second})).toEqual([first,second]);
    expect(store.compareAndSwap).toHaveBeenLastCalledWith("2026-12-06T21:00:00Z",[first,second],expect.any(String));
  });
  it("does not revive a favourite referencing a garment deleted during a concurrent write",async()=>{
    const store:FavouriteStore={read:vi.fn().mockResolvedValueOnce(snapshot([])).mockResolvedValueOnce(snapshot([],wardrobe.slice(1))),compareAndSwap:vi.fn().mockResolvedValue(false)};
    await expect(commitFavouriteChange(store,{outfitId:"first",entry:first})).rejects.toThrow("no longer");
    expect(store.compareAndSwap).toHaveBeenCalledTimes(1);
  });
  it("does not write when the cloud row is unavailable or the mutation is already applied",async()=>{
    const compareAndSwap=vi.fn();
    const store:FavouriteStore={read:vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(snapshot([first])),compareAndSwap};
    await expect(commitFavouriteChange(store,{outfitId:"first",entry:first})).rejects.toThrow();
    expect(await commitFavouriteChange(store,{outfitId:"first",entry:first})).toEqual([first]);
    expect(compareAndSwap).not.toHaveBeenCalled();
  });
  it("stops after four failed compare-and-swap attempts",async()=>{
    const store:FavouriteStore={read:vi.fn().mockResolvedValue(snapshot([])),compareAndSwap:vi.fn().mockResolvedValue(false)};
    await expect(commitFavouriteChange(store,{outfitId:"first",entry:first})).rejects.toThrow("Refresh");
    expect(store.compareAndSwap).toHaveBeenCalledTimes(4);
  });
});
