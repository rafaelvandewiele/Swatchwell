// Explicitly opted-in, read-only release smoke test. Never sends email, creates a
// checkout, accesses an account, or calls a mutating HTTP method.
import assert from "node:assert/strict";
const origins=["https://swatchwell.app","https://swatchwell.veyca.dev"];
const api="https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/";
const endpoints=["create-checkout-session","create-billing-portal","admin-update-subscription","account-deletion","import-wardrobe-product","wear-history-mutate"];
const foreign="https://swatchwell.app.attacker.invalid";
const request=(url,options={})=>fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(15000)});
const challenges=[];
const checks=origins.flatMap(origin=>["/","/login","/register","/forgot-password","/dashboard","/settings","/auth/callback","/account-deletion/confirm"].map(path=>async()=>{
  const r=await request(origin+path);
  // A verified Cloudflare challenge is not a successful origin test. Report it
  // separately without weakening the zone's bot protection or hiding unknown 403s.
  if(r.status===403 && r.headers.get("cf-mitigated")==="challenge"){
    challenges.push(origin+path);
    console.warn("UNVERIFIED browser challenge "+origin+path+" (cf-mitigated: challenge)");
    await r.body?.cancel();
    return;
  }
  assert.equal(r.status,200,origin+path+"; cf-mitigated="+(r.headers.get("cf-mitigated")??"absent")+"; server="+(r.headers.get("server")??"unknown")+"; cf-ray="+(r.headers.get("cf-ray")??"absent"));
  assert.match(r.headers.get("content-type")??"",/text\/html/i);
  assert.equal(r.headers.get("referrer-policy"),"no-referrer");
  if(path!=="/"){
    assert.match(r.headers.get("cache-control")??"",/no-store/i);
    assert.match(r.headers.get("x-robots-tag")??"",/noindex/i);
  }
  await r.body?.cancel();
  console.log("PASS GET "+origin+path);
}));
for(const endpoint of endpoints)for(const origin of [...origins,foreign])checks.push(async()=>{
  const r=await request(api+endpoint,{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,apikey,content-type"}});
  const allow=r.headers.get("access-control-allow-origin");
  if(origin===foreign){
    assert.notEqual(allow,foreign);
    assert.notEqual(allow,"*");
  }else{
    assert.ok(r.ok,endpoint+" preflight "+r.status+" for "+origin);
    assert.equal(allow,origin,endpoint);
    assert.match(r.headers.get("access-control-allow-methods")??"",/POST/i);
    assert.match(r.headers.get("vary")??"",/origin/i);
  }
  await r.body?.cancel();
  console.log("PASS OPTIONS "+endpoint+" "+origin+" ("+r.status+")");
});
const failures=[];
for(let i=0;i<checks.length;i+=5){
  const results=await Promise.allSettled(checks.slice(i,i+5).map(check=>check()));
  for(const result of results)if(result.status==="rejected")failures.push(result.reason);
}
for(const failure of failures)console.error(failure);
assert.equal(failures.length,0,"Live routing/CORS check failures");
console.log("PASS "+(checks.length-challenges.length)+" read-only checks; "+challenges.length+" browser-challenged routes remain unverified");
if(challenges.length) console.warn("Browser review required: "+challenges.join(", "));
