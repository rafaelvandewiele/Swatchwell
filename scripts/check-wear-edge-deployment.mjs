// Deliberate, anonymous production deployment smoke check; never writes data.
import assert from "node:assert/strict";
const url="https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/wear-history-mutate";
const origins=["https://swatchwell.app","https://swatchwell.veyca.dev"];
async function request(method,headers={},body){
 const response=await fetch(url,{method,headers,body,redirect:"error",signal:AbortSignal.timeout(12000)});
 const json=await response.json().catch(()=>null);
 return {status:response.status,headers:response.headers,json};
}
for (const origin of origins) {
const preflight=await request("OPTIONS",{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,apikey,content-type"});
assert.equal(preflight.status,204,"Allowed production CORS");
assert.equal(preflight.headers.get("access-control-allow-origin"),origin);
assert.match(preflight.headers.get("access-control-allow-methods")??"",/POST/i);
assert.match(preflight.headers.get("cache-control")??"",/no-store/i);
const denied=await request("OPTIONS",{Origin:"https://untrusted.example.invalid","Access-Control-Request-Method":"POST"});
assert.equal(denied.status,403);
assert.equal(denied.headers.get("access-control-allow-origin"),null);
const noAuth=await request("POST",{Origin:origin,"Content-Type":"application/json"},"{}");
assert.equal(noAuth.status,401);
assert.equal(noAuth.json?.error,"authentication_required");
const get=await request("GET",{Origin:origin});
assert.equal(get.status,405);
assert.equal(get.json?.error,"method_not_allowed");
console.log("PASS deployed wear Edge responds with production CORS, no-store, rejected foreign origin, authentication and method restrictions: "+origin);
}
