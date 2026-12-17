const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const lockPath = path.join(root, "package-lock.json");
const readLock = () => JSON.parse(readFileSync(lockPath, "utf8"));
const previous = readLock();
execFileSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--save-dev", "--save-exact", "--workspace", "apps/web", "vite@8.3.7"], { cwd: root, stdio: "inherit" });
const current = readLock();
for (const name of new Set([...Object.keys(previous.packages), ...Object.keys(current.packages)])) {
  const value = current.packages[name];
  if (JSON.stringify(value) !== JSON.stringify(previous.packages[name])) {
    const parts = JSON.stringify([name, value ?? null]).match(/.{1,190}/g);
    for (const [index, part] of parts.entries()) {
      console.log("VITE_LOCK_PART " + JSON.stringify([name, index, parts.length, part]));
    }
  }
}
console.log("VITE_LOCK_COMPLETE " + Object.keys(current.packages).length);
console.log("VITE_LOCK_SHA " + require("node:crypto").createHash("sha256").update(readFileSync(lockPath)).digest("hex"));
execFileSync("npm", ["ci", "--no-audit"], { cwd: root, stdio: "inherit" });
