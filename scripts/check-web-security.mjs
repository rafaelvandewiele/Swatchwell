// Offline check of a supported subset of Cloudflare Pages _headers syntax.
// It is not a replacement for checking actual HTTP responses after deployment.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

function parseHeaderRules(source){
  const rules=[];let current=null;
  for(const raw of source.split(/\r?\n/)){
    const line=raw.trim();
    if(!line||line.startsWith("#"))continue;
    if(raw.length>2000)throw Error("Cloudflare header line too long");
    if(!/^\s/.test(raw)){
      if(!(line.startsWith("/")||line.startsWith("https://"))||(line.match(/\*/g)||[]).length>1)throw Error("Invalid header pattern");
      current={pattern:line,headers:{}};rules.push(current);continue;
    }
    const colon=line.indexOf(":");
    if(!current||colon<1)throw Error("Invalid header declaration");
    const name=line.slice(0,colon).toLowerCase(),value=line.slice(colon+1).trim();
    if(!value||Object.hasOwn(current.headers,name))throw Error("Empty or duplicate header");
    current.headers[name]=value;
  }
  if(rules.length>100||new Set(rules.map(r=>r.pattern)).size!==rules.length)throw Error("Cloudflare rule limit or duplicate rule");
  return rules;
}

function effectiveHeaders(rules,url){
  // The matcher only accepts the absolute HTTPS fixture URLs used by this test.
  const target=/^(https:\/\/[^/?#]+)(\/[^?#]*)?(?:[?#].*)?$/.exec(url);
  if(!target)throw Error("Invalid test URL");
  const origin=target[1],path=target[2]||"/",out={};
  for(const rule of rules){
    const value=rule.pattern.startsWith("https://")?origin+path:path;
    const pattern=rule.pattern.replace(/[.+?^$(){}|[\]\\]/g,"\\$&").replace(/:[A-Za-z]\w*/g,"[^./]+").replace(/\*/g,".*");
    if(!new RegExp("^"+pattern+"$").test(value))continue;
    for(const [name,header] of Object.entries(rule.headers))out[name]=out[name]?out[name]+", "+header:header;
  }
  return out;
}

function securityChecks(source,htmlSource,routeSource,host){
  const rules=parseHeaderRules(source),checks=[];
  const check=(name,pass)=>checks.push({name,pass:Boolean(pass)});
  const routeEntries=Object.fromEntries([...routeSource.matchAll(/^\s*"([^"]+)":\s*"([^"]+)",?\s*$/gm)].map(m=>[m[1],m[2]]));
  const pages=key=>{const match=routeSource.match(new RegExp("export const "+key+" = \\[([^\\]]+)\\] as const"));if(!match)throw Error("Missing "+key);return [...match[1].matchAll(/"([^"]+)"/g)].map(m=>m[1]);};
  const allPrivate=[...pages("AUTH_PAGES"),...pages("DASHBOARD_PAGES"),"Confirm account deletion"].map(page=>routeEntries[page]);
  for(const path of allPrivate){
    if(!path)throw Error("Unknown protected route");
    for(const variant of [path,path+"/"]){
      const h=effectiveHeaders(rules,host+variant+"?test=1");
      check("private headers "+variant,h["cache-control"]==="no-store"&&h["x-robots-tag"]==="noindex, nofollow"&&h["referrer-policy"]==="no-referrer");
    }
  }
  // Public accessibility and search indexing are distinct. The marketing
  // pages stay indexable; legal drafts and consumer declaration pages must
  // remain non-indexed, non-cached and readable without an account.
  const indexable=new Set(["Home","Product","Solutions","Resources","Pricing"]);
  const privatePublic=new Set(["Privacy policy","Terms and conditions","Cookie policy","Subscription policy","Acceptable use policy","Legal notice","Withdraw contract"]);
  for(const page of pages("PUBLIC_PAGES")){
    const path=routeEntries[page];
    if(!path)throw Error("Unknown public route");
    if(indexable.has(page)){
      check("public remains indexable "+path,!effectiveHeaders(rules,host+path)["x-robots-tag"]);
      continue;
    }
    check("explicit public route policy "+path,privatePublic.has(page));
    for(const variant of [path,path+"/"]){
      const h=effectiveHeaders(rules,host+variant+"?test=1");
      check("public draft/intake headers "+variant,h["cache-control"]==="no-store"&&h["x-robots-tag"]==="noindex, nofollow"&&h["referrer-policy"]==="no-referrer");
    }
  }
  for(const hostName of ["swatchwell.pages.dev","preview-branch.swatchwell.pages.dev"]){
    for(const path of ["/","/pricing","/settings","/auth/callback"]){
      const h=effectiveHeaders(rules,"https://"+hostName+path);
      check("preview noindex "+hostName+path,h["x-robots-tag"]?.includes("noindex"));
    }
  }
  for(const path of ["/","/index.html","/assets/index.js","/garments/shirt.svg.gz"]){
    const h=effectiveHeaders(rules,host+path),csp=h["content-security-policy"]??"",report=h["content-security-policy-report-only"]??"";
    check("baseline "+path,h["x-frame-options"]==="DENY"&&h["x-content-type-options"]==="nosniff"&&h["referrer-policy"]==="no-referrer"&&csp.includes("frame-ancestors 'none'")&&csp.includes("object-src 'none'")&&csp.includes("base-uri 'none'")&&csp.includes("form-action 'self'"));
    check("strict candidate "+path,report.includes("script-src 'self'")&&report.includes("script-src-attr 'none'")&&report.includes("fonts.googleapis.com")&&report.includes("fonts.gstatic.com")&&report.includes("https://uafuoobiouxscsqkkcep.supabase.co")&&!/report-uri|report-to|'unsafe-eval'/.test(report)&&!csp.includes("default-src"));
  }
  check("legacy root callback no-store",effectiveHeaders(rules,host+"/?code=example")["cache-control"]==="no-store");
  check("index shell no-store",effectiveHeaders(rules,host+"/index.html")["cache-control"]==="no-store");
  check("assets do not inherit no-store",!effectiveHeaders(rules,host+"/assets/index.js")["cache-control"]);
  check("HTML does not override privacy",/<meta name="referrer" content="no-referrer" \/>/.test(htmlSource)&&!/<meta name="referrer" content="same-origin"/.test(htmlSource));
  check("no broad HSTS or COOP rollout",!/\bStrict-Transport-Security:|Cross-Origin-Opener-Policy:|Cross-Origin-Embedder-Policy:/.test(source));
  return checks;
}

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
for (const host of ["https://swatchwell.app","https://swatchwell.veyca.dev"]) {
  const checks = securityChecks(read("../apps/web/public/_headers"),read("../apps/web/index.html"),read("../apps/web/src/lib/routes.ts"),host);
  for (const check of checks) test(host+" "+check.name, () => assert.equal(check.pass, true));
}
const invalid=["  Broken: x","/foo/**\n  Header: x","/*\n  Header: x\n  header: y","/*\n  Header: ","/*\n  Header: x\n/*\n  Header: y"].concat("/*\n  Header: "+"x".repeat(2001));
for (const [index,source] of invalid.entries()) test("invalid header fixture "+index, () => assert.throws(()=>parseHeaderRules(source)));
