import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const css=readFileSync(new URL("../apps/web/src/App.css",import.meta.url),"utf8");
const responsive=readFileSync(new URL("../apps/web/src/responsive-polish.css",import.meta.url),"utf8");
describe("workspace sidebar layout",()=>{
  it("uses a single locale-independent column and a natural-height sidebar",()=>{
    expect(css).toContain("--workspace-sidebar-width: 308px");
    expect(css).toContain("grid-template-columns: var(--workspace-sidebar-width) minmax(0, 1fr)");
    expect(css).toContain("width: var(--workspace-sidebar-width)");
    expect(css).toContain("position: sticky");
    expect(css).not.toMatch(/\.sidebar\s*\{[^}]*overflow(?:-y)?:\s*(?:auto|scroll|hidden|clip)/);
    expect(responsive).not.toMatch(/\.sidebar\s*\{[^}]*overflow(?:-y)?:\s*(?:auto|scroll|hidden|clip)/);
    expect(css).not.toMatch(/\.main-content\s*\{[^}]*margin-left:\s*\d+px/);
  });
  it("keeps all controls reachable in short windows and uses the existing mobile disclosure",()=>{
    expect(css).toContain("max-height: 740px");
    expect(css).toContain(".sidebar { position: static;");
    expect(responsive).toContain(".app-shell .sidebar { display:none; }");
  });
});
