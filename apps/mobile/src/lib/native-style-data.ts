// Compatibility exports; keep the same wardrobe normalization on both platforms.
export {
  STORED_CATEGORY_LABELS as CATEGORY_LABELS,
  sortStoredOutfitLayers as sortNativeOutfitLayers,
  validStoredPhotoSegment as validPhotoSegment,
  type StoredWardrobeGarment as NativeGarment,
  normalizeStoredWardrobe as normalizeNativeWardrobe,
  type StoredPhotoItem as PhotoItem,
  storedPhotoPaths as nativePhotoPaths,
  readStoredColourAnalysis as readNativeColourAnalysis,
  type StoredStyleData as NativeStyleData,
  readStoredStyleData as readNativeStyleData,
} from '@swatchwell/outfit-engine';
