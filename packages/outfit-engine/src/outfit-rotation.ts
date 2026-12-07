export type GarmentStatus = "available" | "laundry" | "unavailable" | "repair";
export interface GarmentStatusRecord { item_id: string; status: GarmentStatus; updated_at?: string }
export interface OutfitWearRecord { id: string; item_ids: string[]; outfit_name?: string | null; worn_on: string; created_at?: string }

export function isGarmentAvailable(status: GarmentStatus | undefined, includeUnavailable = false): boolean {
  return includeUnavailable || !status || status === "available";
}
export function outfitSignature(itemIds: string[]): string {
  return [...new Set(itemIds)].sort().join("|");
}
function calendarDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const parsed = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value) return null;
  return parsed / 86400000;
}
export function isWithinRepeatWindow(wornOn: string, candidateDate: string, days: number): boolean {
  if (!Number.isFinite(days) || days <= 0) return false;
  const worn = calendarDay(wornOn), candidate = calendarDay(candidateDate);
  // Calendar days do not become 23 or 25 hours when daylight saving changes.
  // Preserve the existing absolute window: nearby future records also count.
  return worn !== null && candidate !== null && Math.abs(candidate - worn) < days;
}
export function filterRecentOutfits<T extends { item_ids: string[]; worn_on: string }>(outfits: T[], candidateDate: string, days: number): T[] {
  return outfits.filter((entry) => isWithinRepeatWindow(entry.worn_on, candidateDate, days));
}
export function sortWearHistory<T extends { worn_on: string; created_at?: string }>(records: T[]): T[] {
  return [...records].sort((a,b) => b.worn_on.localeCompare(a.worn_on) || (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}
