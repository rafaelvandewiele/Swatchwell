// Compatibility exports: native and web now share the same record/version validation.
export {
  resolveShoppingDraft as resolveNativeShoppingDraft,
  sameShoppingItem as sameNativeShoppingItem,
  sameShoppingStorageEntry as sameNativeShoppingEntry,
  readShoppingStorageEntry as readNativeShoppingEntry,
  readShoppingStorageList as readNativeShoppingList,
  nextShoppingStamp as nextNativeShoppingStamp,
  validateSavedShopping as validateSavedNativeShopping,
  type ShoppingStorageEntry as NativeShoppingEntry,
} from '@swatchwell/outfit-engine';
