import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageDirectory = path.join(root, "node_modules", "react-native-svg");
const manifestPath = path.join(packageDirectory, "package.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

if (manifest.name !== "react-native-svg" || manifest.version !== "15.16.0") {
  throw new Error("Expected react-native-svg@15.16.0 before applying the CSS surface patch.");
}

for (const [name, expected] of [
  ["css-select", "^5.1.0"],
  ["css-tree", "^1.1.3"],
]) {
  const actual = manifest.dependencies?.[name];
  if (actual !== undefined && actual !== expected) {
    throw new Error(`Unexpected react-native-svg dependency ${name}: ${actual}`);
  }
  delete manifest.dependencies?.[name];
}

if (manifest.dependencies && Object.keys(manifest.dependencies).length === 0) {
  delete manifest.dependencies;
}
if (Array.isArray(manifest.files)) {
  manifest.files = manifest.files.filter((entry) => entry !== "css");
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

for (const relativePath of [
  "css",
  "src/css",
  "lib/commonjs/css",
  "lib/module/css",
  "lib/typescript/css",
]) {
  const target = path.resolve(packageDirectory, relativePath);
  if (!target.startsWith(packageDirectory + path.sep)) {
    throw new Error("Refusing to remove a path outside react-native-svg.");
  }
  await rm(target, { recursive: true, force: true });
}
