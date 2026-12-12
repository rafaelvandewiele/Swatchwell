// Independent Cloudflare scheduled monitor. No public send endpoint,
// no consumer records, no Resend dependency and no service-role key.
const HEALTH_URL="https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/withdrawal-monitor-health";
const FROM="monitor@alerts.swatchwell.app",TO="swatchwell@veyca.dev",STATE_KEY="withdrawal-monitor-v1";
const secretPattern=/^[a-f0-9]{64}$/;
const HOUR=3600000;
async function readHealth(env,fetcher){
  try{
    const r=await fetcher(HEALTH_URL,{method:"GET",redirect:"error",cache:"no-store",
      headers:{Authorization:"Bearer "+env.MONITOR_TOKEN},signal:AbortSignal.timeout(10000)});
    if(r.status!==200)return false;
    const body=await r.json();
    return !!body&&typeof body==="object"&&!Array.isArray(body)&&Object.keys(body).length===1&&body.healthy===true;
  }catch{return false;}
}
function validState(s,now){
  return !!s&&typeof s==="object"&&typeof s.healthy==="boolean"&&
    (s.healthy?s.lastAlertAt===null:Number.isSafeInteger(s.lastAlertAt)&&s.lastAlertAt>=0&&s.lastAlertAt<=now);
}
async function send(env,kind,now){
  const messages={
    unhealthy:["Swatchwell - consumer contract system requires attention","The independent consumer contract health check failed. Inspect withdrawal receipts, contract confirmation delivery and the administrator review queues. Do not assume a declaration or paid contract has been acknowledged."],
    recovered:["Swatchwell - consumer contract health recovered","The independent consumer contract health check is healthy again. Verify any outstanding manual incident before closing it."],
    state:["Swatchwell - monitor state unavailable","The independent monitoring state could not be read. Alert suppression and recovery tracking may be unavailable. Inspect the Cloudflare monitor."]
  };
  const [subject,message]=messages[kind];
  try{
    await env.EMAIL.send({from:FROM,to:TO,subject,text:message+"\nChecked (UTC): "+new Date(now).toISOString()+"\nhttps://swatchwell.app/settings"});
  }catch{throw Error("withdrawal_alert_send_failed");}
}
export async function runWithdrawalMonitor(env,fetcher=fetch,now=Date.now()){
  if(!env||typeof env.MONITOR_TOKEN!=="string"||!secretPattern.test(env.MONITOR_TOKEN)||
     typeof env.ALERT_STATE?.get!=="function"||typeof env.ALERT_STATE?.put!=="function"||
     typeof env.EMAIL?.send!=="function"||!Number.isSafeInteger(now))throw Error("withdrawal_monitor_not_configured");
  const healthy=await readHealth(env,fetcher);
  let previous;
  try{previous=await env.ALERT_STATE.get(STATE_KEY,"json");}
  catch{
    // At most one fallback alert per 30-minute schedule slot when the
    // cooldown store is unreachable. Log a generic failed invocation.
    if(Math.floor(now/60000)%30===0)await send(env,"state",now);
    throw Error("withdrawal_monitor_state_unavailable");
  }
  if(!validState(previous,now))previous=null;
  if(healthy){
    if(previous?.healthy===true)return "healthy";
    if(previous?.healthy===false)await send(env,"recovered",now);
    await env.ALERT_STATE.put(STATE_KEY,JSON.stringify({healthy:true,lastAlertAt:null}));
    return previous?"recovered":"healthy";
  }
  if(previous?.healthy===false&&now-previous.lastAlertAt<HOUR)return "cooldown";
  await send(env,"unhealthy",now);
  // Persist only after the send was accepted. An uncertain KV write may
  // duplicate a warning; never silently suppress an unsent warning.
  await env.ALERT_STATE.put(STATE_KEY,JSON.stringify({healthy:false,lastAlertAt:now}));
  return "alerted";
}
export default {
  fetch(){return new Response(null,{status:404});},
  async scheduled(controller,env){await runWithdrawalMonitor(env,fetch,controller.scheduledTime);}
};
