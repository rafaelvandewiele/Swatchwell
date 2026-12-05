// Best-effort protection within a warm Edge Function isolate. A durable, global
// gateway limit is still required for production abuse protection.
export function createImportLimiter(now: () => number = Date.now) {
  const limits = new Map<string, { started: number; count: number; active: boolean }>();
  let active = 0;
  return (userId: string): (() => void) | null => {
    const time = now();
    for (const [id, entry] of limits) if (!entry.active && time - entry.started >= 60_000) limits.delete(id);
    let entry = limits.get(userId);
    if (active >= 4 || entry?.active || (entry && entry.count >= 10) || (!entry && limits.size >= 1000)) return null;
    if (!entry) {
      entry = { started: time, count: 0, active: false };
      limits.set(userId, entry);
    }
    entry.active = true;
    entry.count++;
    active++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry.active = false;
      active--;
    };
  };
}
