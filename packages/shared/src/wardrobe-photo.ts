// An explicit tombstone is different from old missing/empty image keys.
// It prevents legacy browser migration and signed URL creation after removal.
export const REMOVED_WARDROBE_PHOTO_KEY = "swatchwell:photo-removed:v1";
export function isRemovedWardrobePhoto(key:unknown):boolean {
  return key === REMOVED_WARDROBE_PHOTO_KEY;
}
export function scopedLegacyPhotoKeys(userId:string,itemId:string,key?:string):string[] {
  return [...new Set([key?.startsWith(userId+":") ? key : "",userId+":"+itemId].filter(Boolean))];
}
export function hasScopedLegacyPhoto(userId:string,key?:string):boolean {
  return !!key && key.startsWith(userId+":") && key.length>userId.length+1;
}
// Editing metadata must preserve the tombstone or the legacy migration key.
// Only a newly selected and successfully uploaded file replaces it.
export function wardrobePhotoKeyAfterEdit(userId:string,itemId:string,previousKey:string|undefined,uploaded:boolean):string {
  return uploaded ? userId+"/"+itemId : previousKey??"";
}
