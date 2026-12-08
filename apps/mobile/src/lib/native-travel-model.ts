// Compatibility exports: native and web now share the same record/version validation.
export {
  TRAVEL_PAGE_SIZE as NATIVE_TRAVEL_PAGE_SIZE,
  sameTravelPlan as sameNativeTravelPlan,
  sameTravelStorageEntry as sameNativeTravelEntry,
  readTravelStorageRow as readNativeTravelRow,
  projectTravelStorageRow as projectNativeTravelRow,
  removedTravelItemIds as removedNativeTravelItemIds,
  readTravelStoragePage as readNativeTravelPage,
  sortTravelStorageEntries as sortNativeTravelEntries,
  nextTravelStamp as nextNativeTravelStamp,
  travelWritePlan as nativeTravelWritePlan,
  validateSavedTravel as validateSavedNativeTravel,
  type TravelStorageRow as NativeTravelRow,
  type TravelStorageEntry as NativeTravelEntry,
} from '@swatchwell/outfit-engine';
