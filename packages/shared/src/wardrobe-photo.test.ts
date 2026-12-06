import {describe,it,expect} from "vitest";
import {REMOVED_WARDROBE_PHOTO_KEY,isRemovedWardrobePhoto,scopedLegacyPhotoKeys,hasScopedLegacyPhoto,wardrobePhotoKeyAfterEdit} from "./wardrobe-photo";
describe("private wardrobe photo state",()=>{
  it("preserves explicit removal during metadata edits; only a new upload resets it",()=>{
    expect(isRemovedWardrobePhoto(REMOVED_WARDROBE_PHOTO_KEY)).toBe(true);
    expect(isRemovedWardrobePhoto("")).toBe(false);
    expect(wardrobePhotoKeyAfterEdit("owner","piece",REMOVED_WARDROBE_PHOTO_KEY,false)).toBe(REMOVED_WARDROBE_PHOTO_KEY);
    expect(wardrobePhotoKeyAfterEdit("owner","piece",REMOVED_WARDROBE_PHOTO_KEY,true)).toBe("owner/piece");
    expect(wardrobePhotoKeyAfterEdit("owner","piece",undefined,false)).toBe("");
    expect(wardrobePhotoKeyAfterEdit("owner","piece","owner:legacy",false)).toBe("owner:legacy");
  });
  it("never deletes or restores an unscoped or other account's local key",()=>{
    expect(scopedLegacyPhotoKeys("owner","piece","other:legacy")).toEqual(["owner:piece"]);
    expect(scopedLegacyPhotoKeys("owner","piece","legacy")).toEqual(["owner:piece"]);
    expect(scopedLegacyPhotoKeys("owner","piece","owner:legacy")).toEqual(["owner:legacy","owner:piece"]);
    expect(scopedLegacyPhotoKeys("owner","piece","owner:piece")).toEqual(["owner:piece"]);
    for(const key of [undefined,"","owner/piece","other:piece","owner:",REMOVED_WARDROBE_PHOTO_KEY])
      expect(hasScopedLegacyPhoto("owner",key)).toBe(false);
    expect(hasScopedLegacyPhoto("owner","owner:legacy")).toBe(true);
  });
});
