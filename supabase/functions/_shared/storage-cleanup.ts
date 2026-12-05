export interface StorageTreeEntry {
  name: string;
  id?: string | null;
}

export interface StorageListPage {
  limit: number;
  offset: number;
}

export type StorageTreeLister = (
  directory: string,
  page: StorageListPage,
) => Promise<{ data: StorageTreeEntry[] | null; error: unknown | null }>;

export async function collectStorageObjectPaths(
  root: string,
  list: StorageTreeLister,
  pageSize = 1000,
): Promise<string[]> {
  if (!root.trim() || root === "." || root === ".." || root.includes("/") || root.includes("\\")) throw new Error("A valid storage root is required.");
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 1000) {
    throw new Error("A positive page size is required.");
  }

  const pendingDirectories = [root];
  const objectPaths: string[] = [];
  const visited = new Set<string>();

  while (pendingDirectories.length > 0) {
    const directory = pendingDirectories.pop()!;
    let offset = 0;

    while (true) {
      const { data, error } = await list(directory, { limit: pageSize, offset });
      if (error) throw error;

      if (!Array.isArray(data) || data.length > pageSize) throw new Error("Storage returned an invalid page.");
      const entries = data;
      for (const entry of entries) {
        if (
          !entry.name ||
          entry.name === "." ||
          entry.name === ".." ||
          entry.name.includes("/") ||
          entry.name.includes("\\") ||
          (entry.id !== null && (typeof entry.id !== "string" || !entry.id))
        ) {
          throw new Error("Storage returned an invalid child name.");
        }

        const path = directory + "/" + entry.name;
        if (visited.has(path)) throw new Error("Storage returned duplicate paths.");
        visited.add(path);
        if (visited.size > 100000) throw new Error("Storage listing exceeded the safe cleanup bound.");
        if (entry.id === null) pendingDirectories.push(path);
        else objectPaths.push(path);
      }

      if (entries.length < pageSize) break;
      offset += entries.length;
    }
  }

  return objectPaths;
}
