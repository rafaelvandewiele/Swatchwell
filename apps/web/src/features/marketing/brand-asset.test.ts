import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { resolve } from "node:path";
const dir=resolve(import.meta.dirname,"../../../public");
describe("standalone full brand lockup",()=>{
 it("embeds the exact compact logo and outlined English slogan",()=>{
   const svg=readFileSync(resolve(dir,"logo-full.svg"),"utf8");
   const logo=readFileSync(resolve(dir,"logo.png"));
   expect(svg).toContain("Tomorrow's outfit starts today.");
   expect(svg).toContain("data:image/png;base64,"+logo.toString("base64"));
   expect(svg.match(/<path transform="translate\(/g)).toHaveLength(28);
   expect(svg).not.toContain("<text");
   expect(svg).not.toContain("<script");
   expect(svg).not.toContain("href=\"https:");
 });
});
