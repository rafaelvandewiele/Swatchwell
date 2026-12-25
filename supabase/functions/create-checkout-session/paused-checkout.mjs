// Explicit free-first release mode. No provider, database or credentials are
// accessed. Reopening sales requires a reviewed replacement deployment,
// never a client flag, a query parameter or an environment-variable shortcut.
function allowedOrigin(origin){
  return origin==="https://swatchwell.app"||origin==="https://swatchwell.veyca.dev"||
    /^https:\/\/[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(origin)||
    /^http:\/\/localhost:\d+$/.test(origin);
}
export function pausedCheckout(req){
  const origin=req.headers.get("Origin")??"";
  const headers={
    "Access-Control-Allow-Origin":allowedOrigin(origin)?origin:"https://swatchwell.veyca.dev",
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Vary":"Origin",
    "Cache-Control":"no-store"
  };
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  const body=req.method==="POST"
    ?{error:"New Premium subscriptions are temporarily unavailable.",code:"new_checkout_paused"}
    :{error:"Method not allowed"};
  return new Response(JSON.stringify(body),{status:req.method==="POST"?503:405,headers:{...headers,"Content-Type":"application/json","Allow":"POST, OPTIONS"}});
}
