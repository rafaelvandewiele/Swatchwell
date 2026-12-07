/** Account-scoped optimistic wardrobe writes. Never replace a stale whole wardrobe.
 * The store performs the revision comparison atomically in the database. */
export interface WardrobeSnapshot {
  wardrobe: unknown[];
  updatedAt: string;
}

export interface WardrobeMutation {
  id: string;
  previous: unknown | null;
  next: unknown | null;
  /** A replacement photo can change without altering its garment metadata. */
  touch?: boolean;
}

export interface WardrobeStore {
  read(): Promise<WardrobeSnapshot | null>;
  compareAndSwap(expectedRevision: string, wardrobe: unknown[], newRevision: string): Promise<boolean>;
  insert(wardrobe: unknown[], revision: string): Promise<boolean>;
}

export class WardrobeSyncConflict extends Error {
  constructor() {
    super("The garment was changed on another device. Refresh your wardrobe before trying again.");
    this.name = "WardrobeSyncConflict";
  }
}

function itemId(value: unknown): string | undefined {
  return value !== null && typeof value === "object" && "id" in value && typeof value.id === "string" ? value.id : undefined;
}

// Postgres jsonb may reorder object keys. Undefined optional properties are
// omitted on the wire, and must not be mistaken for concurrent changes.
function same(left: unknown, right: unknown): boolean {
  const serialize = (value: unknown) => JSON.stringify(value, (_key, entry: unknown) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0))
      : entry);
  return serialize(left) === serialize(right);
}

export function mergeWardrobeMutation(current: readonly unknown[], change: WardrobeMutation): unknown[] {
  if (!change.id || (change.previous !== null && itemId(change.previous) !== change.id) ||
      (change.next !== null && itemId(change.next) !== change.id)) throw new Error("Invalid wardrobe mutation.");
  const matches = current.filter(entry => itemId(entry) === change.id);
  if (matches.length > 1) throw new WardrobeSyncConflict();
  const existing = matches[0] ?? null;
  // Retrying an already applied mutation is safe.
  if (same(existing, change.next)) return [...current];
  if (!same(existing, change.previous)) throw new WardrobeSyncConflict();
  if (change.next === null) return current.filter(entry => itemId(entry) !== change.id);
  if (existing === null) return [change.next, ...current];
  return current.map(entry => itemId(entry) === change.id ? change.next : entry);
}

export async function commitWardrobeMutation(store: WardrobeStore, change: WardrobeMutation): Promise<unknown[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const snapshot = await store.read();
    const current = snapshot?.wardrobe ?? [];
    if (!Array.isArray(current)) throw new Error("Invalid cloud wardrobe.");
    const merged = mergeWardrobeMutation(current, change);
    if (same(current, merged) && !change.touch) return merged;
    if (!snapshot) {
      // A simultaneous first insert must never overwrite the existing row.
      if (await store.insert(merged, new Date().toISOString())) return merged;
      continue;
    }
    const previousTime = Date.parse(snapshot.updatedAt);
    if (!Number.isFinite(previousTime)) throw new Error("Invalid cloud wardrobe revision.");
    const revision = new Date(Math.max(Date.now(), previousTime + 1)).toISOString();
    if (await store.compareAndSwap(snapshot.updatedAt, merged, revision)) return merged;
  }
  throw new WardrobeSyncConflict();
}
