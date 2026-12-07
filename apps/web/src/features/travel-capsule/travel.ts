// Preserve the web API while native and web share the same travel calculations.
export {
  inclusiveTripDays, validateTrip, getTravelMissingCategories, classifyTravelWeather,
  selectTravelOutfit, buildTripOutfits, createTravelPlan, reconcilePacking,
  addPackingGarment, removePackingGarment, sanitizeTravelPlanForWardrobe,
  regenerateTravelPlan, refreshTravelDay, isStoredTravelPlan,
  type TripType, type TripInput, type PackingEntry, type TripDay,
  type ManualEssential, type TravelPlan, type TravelWeather,
} from "@swatchwell/outfit-engine";
