import { describe, expect, it, vi } from "vitest";
import { commitWardrobeMutation, mergeWardrobeMutation, WardrobeSyncConflict, type WardrobeStore } from "./wardrobe-sync";

const shirt={id:"shirt",name:"Shirt",color:"#FFFFFF"}, trousers={id:"trousers",name:"Trousers"}, jacket={id:"jacket",name:"Jacket"};
describe("cross-origin wardrobe synchronization",()=>{
  it("preserves unrelated additions and changes from another device",()=>{
    expect(mergeWardrobeMutation([shirt,trousers],{id:"jacket",previous:null,next:jacket})).toEqual([jacket,shirt,trousers]);
    expect(mergeWardrobeMutation([shirt,{...trousers,name:"Edited remotely"}],{id:"shirt",previous:shirt,next:{...shirt,name:"Oxford"}})).toEqual([{...shirt,name:"Oxford"},{...trousers,name:"Edited remotely"}]);
  });
  it("never revives a deleted item or replaces a concurrently edited item",()=>{
    expect(()=>mergeWardrobeMutation([],{id:"shirt",previous:shirt,next:{...shirt,name:"Oxford"}})).toThrow(WardrobeSyncConflict);
    expect(()=>mergeWardrobeMutation([{...shirt,name:"Remote"}],{id:"shirt",previous:shirt,next:null})).toThrow(WardrobeSyncConflict);
    expect(()=>mergeWardrobeMutation([{...shirt,name:"Remote"}],{id:"shirt",previous:null,next:shirt})).toThrow(WardrobeSyncConflict);
  });
  it("accepts reordered JSON keys and omitted undefined fields",()=>{
    expect(mergeWardrobeMutation([{color:"#FFFFFF",name:"Shirt",id:"shirt"}],{id:"shirt",previous:{...shirt,pattern:undefined},next:null})).toEqual([]);
  });
  it("handles idempotent retries and refuses duplicate identifiers",()=>{
    expect(mergeWardrobeMutation([shirt],{id:"shirt",previous:null,next:shirt})).toEqual([shirt]);
    expect(mergeWardrobeMutation([],{id:"shirt",previous:shirt,next:null})).toEqual([]);
    expect(()=>mergeWardrobeMutation([shirt,shirt],{id:"shirt",previous:shirt,next:null})).toThrow(WardrobeSyncConflict);
  });
  it("re-reads after a revision conflict and merges independent changes",async()=>{
    const read=vi.fn().mockResolvedValueOnce({wardrobe:[shirt],updatedAt:"2026-12-06T10:00:00Z"}).mockResolvedValueOnce({wardrobe:[trousers,shirt],updatedAt:"2026-12-06T10:00:01Z"});
    const compareAndSwap=vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const store:WardrobeStore={read,compareAndSwap,insert:vi.fn()};
    expect(await commitWardrobeMutation(store,{id:"jacket",previous:null,next:jacket})).toEqual([jacket,trousers,shirt]);
    expect(compareAndSwap).toHaveBeenLastCalledWith("2026-12-06T10:00:01Z",[jacket,trousers,shirt],expect.any(String));
  });
  it("never overwrites another device's first row",async()=>{
    const store:WardrobeStore={
      read:vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({wardrobe:[shirt],updatedAt:"2026-12-06T10:00:00Z"}),
      insert:vi.fn().mockResolvedValue(false),
      compareAndSwap:vi.fn().mockResolvedValue(true),
    };
    expect(await commitWardrobeMutation(store,{id:"trousers",previous:null,next:trousers})).toEqual([trousers,shirt]);
    expect(store.insert).toHaveBeenCalledTimes(1);
  });
  it("notifies other devices when a photo changes but metadata is unchanged",async()=>{
    const store:WardrobeStore={
      read:vi.fn().mockResolvedValue({wardrobe:[shirt],updatedAt:"2026-12-06T10:00:00Z"}),
      insert:vi.fn(),compareAndSwap:vi.fn().mockResolvedValue(true),
    };
    expect(await commitWardrobeMutation(store,{id:"shirt",previous:shirt,next:shirt,touch:true})).toEqual([shirt]);
    expect(store.compareAndSwap).toHaveBeenCalledTimes(1);
  });
  it("stops when the same garment changes during retry",async()=>{
    const store:WardrobeStore={
      read:vi.fn().mockResolvedValueOnce({wardrobe:[shirt],updatedAt:"2026-12-06T10:00:00Z"}).mockResolvedValueOnce({wardrobe:[{...shirt,name:"Remote"}],updatedAt:"2026-12-06T10:00:01Z"}),
      insert:vi.fn(),compareAndSwap:vi.fn().mockResolvedValue(false)
    };
    await expect(commitWardrobeMutation(store,{id:"shirt",previous:shirt,next:{...shirt,name:"Local"}})).rejects.toThrow(WardrobeSyncConflict);
    expect(store.compareAndSwap).toHaveBeenCalledTimes(1);
  });
});
