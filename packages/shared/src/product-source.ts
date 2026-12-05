// An optional source reference for manual or automatic wardrobe entry.
// This function does not fetch the link and is not a server-side allowlist.
export function normalizeProductSourceUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const source = new URL(value.trim());
    if (source.protocol !== "https:" || source.username || source.password || source.port) return null;
    const keys: string[] = [];
    source.searchParams.forEach((_value,key) => keys.push(key));
    for (const key of keys) {
      if (!/^(?:color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)) source.searchParams.delete(key);
    }
    source.hash = "";
    return source.href;
  } catch { return null; }
}
