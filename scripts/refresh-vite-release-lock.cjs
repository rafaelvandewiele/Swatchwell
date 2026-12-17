const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const lockPath = path.join(root, "package-lock.json");
const readLock = () => JSON.parse(readFileSync(lockPath, "utf8"));
const previous = readLock();
execFileSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--save-dev", "--save-exact", "--workspace", "apps/web", "vite@8.3.7"], { cwd: root, stdio: "inherit" });
const current = readLock();
for (const name of ["node_modules/vite", "node_modules/@napi-rs/wasm-runtime"]) {
  const entry = JSON.stringify([name, current.packages[name]]);
  for (let offset = 0; offset < entry.length; offset += 42) {
    const bytes = [...Buffer.from(entry.slice(offset, offset + 42), "utf8")];
    console.log("VITE_LOCK_BYTES " + JSON.stringify([name, offset, bytes]));
  }
}
console.log("VITE_LOCK_COMPLETE " + Object.keys(current.packages).length);
console.log("VITE_LOCK_SHA " + require("node:crypto").createHash("sha256").update(readFileSync(lockPath)).digest("hex"));
execFileSync("npm", ["ci", "--no-audit"], { cwd: root, stdio: "inherit" });
