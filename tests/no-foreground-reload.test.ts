import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";

const root=new URL("../apps/web/src/",import.meta.url);
const files=["App.tsx","lib/use-style-data-refresh.ts","features/outfit-history/useWearHistory.ts","features/premium/usePremiumAccess.ts"];
describe("browser return does not reload the workspace",()=>{
  it.each(files)("%s does not register synthetic foreground refresh handlers",path=>{
    const source=readFileSync(new URL(path,root),"utf8");
    expect(source).not.toMatch(/addEventListener\s*\(\s*['"](?:focus|blur|pageshow|visibilitychange|online)['"]/);
  });
  it("preserves actual owner-filtered database update notifications",()=>{
    const source=readFileSync(new URL("lib/style-data-connection.ts",root),"utf8");
    expect(source).toContain("filter:'user_id=eq.'+accountId");
    expect(source).toContain("()=>notify(table)");
    expect(source).toContain("if(active&&status==='SUBSCRIBED')gate.subscribed()");
    const subscription=source.split('\n').find(line=>line.includes('channel.subscribe('));
    expect(subscription).toBeDefined();
    expect(subscription).not.toContain('notify(');
  });
});
