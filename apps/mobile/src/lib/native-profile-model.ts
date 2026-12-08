// Compatibility exports; web and native share the same validation.
export {
  sameStyleProfileInput as sameNativeProfileInput,
  sameStyleProfile as sameNativeProfile,
  readStyleProfiles as readNativeProfiles,
  validateSavedStyleProfile as validateSavedNativeProfile,
} from '@swatchwell/outfit-engine';
