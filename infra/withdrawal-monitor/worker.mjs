// Independent Cloudflare scheduled monitor. No public send endpoint,
// no consumer records, no Sender credential is logged, and no service-role key.
const HEALTH_URL="https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/withdrawal-monitor-health";
const SENDER_URL="https://api.sender.net/v2/message/send";
const FROM={email:"no-reply@swatchwell.app",name:"Swatchwell"},TO={email:"swatchwell@veyca.dev"},STATE_KEY="withdrawal-monitor-v1";
const secretPattern=/^[a-f0-9]{64}$/;
const emailIdPattern=/^[A-Za-z0-9._-]{8,150}$/;
const HOUR=3600000,SAFE_RETRY_MS=55*60000;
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
  if(!s||typeof s!=="object"||typeof s.healthy!=="boolean")return false;
  if(s.healthy)return s.lastAlertAt===null&&(s.pendingSlot===undefined||s.pendingSlot===null);
  if(!Number.isSafeInteger(s.lastAlertAt)||s.lastAlertAt<0||s.lastAlertAt>now)return false;
  if(s.pendingSlot===undefined||s.pendingSlot===null)return s.pendingAt===undefined||s.pendingAt===null;
  const kind=s.pendingKind===undefined?"unhealthy":s.pendingKind;
  return (kind==="unhealthy"||kind==="recovered")&&Number.isSafeInteger(s.pendingSlot)&&s.pendingSlot>=0&&s.pendingSlot<=now&&
    Number.isSafeInteger(s.pendingAt)&&s.pendingAt>=0&&s.pendingAt<=now;
}
async function send(env,kind,slot,fetcher){
  const messages={
    unhealthy:["Swatchwell - consumer contract system requires attention","The independent consumer contract health check failed. Inspect withdrawal receipts, contract confirmation delivery and the administrator review queues. Do not assume a declaration or paid contract has been acknowledged."],
    recovered:["Swatchwell - consumer contract health recovered","The independent consumer contract health check is healthy again. Verify any outstanding manual incident before closing it."]
  };
  const [subject,message]=messages[kind];
  const body=JSON.stringify({from:FROM,to:TO,subject,
    text:message+"\nChecked (UTC): "+new Date(slot).toISOString()+"\nhttps://swatchwell.app/settings"});
  try{
    const response=await fetcher(SENDER_URL,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+env.SENDER_API_TOKEN,"Content-Type":"application/json","Accept":"application/json",
        "Idempotency-Key":"swatchwell-monitor-"+kind+"-"+slot},body});
    if(!response.ok)throw Error();
    const result=await response.json();
    if(result?.success!==true||typeof result.emailId!=="string"||!emailIdPattern.test(result.emailId))throw Error();
  }catch{throw Error("withdrawal_alert_send_failed");}
}
function completedFailure(at){return {healthy:false,lastAlertAt:at,pendingSlot:null,pendingAt:null};}
function pendingFailure(lastAlertAt,kind,slot,attemptAt){return {healthy:false,lastAlertAt,pendingKind:kind,pendingSlot:slot,pendingAt:attemptAt};}
export async function runWithdrawalMonitor(env,fetcher=fetch,now=Date.now()){
  if(!env||typeof env.MONITOR_TOKEN!=="string"||!secretPattern.test(env.MONITOR_TOKEN)||
     typeof env.SENDER_API_TOKEN!=="string"||env.SENDER_API_TOKEN.trim().length<16||
     typeof env.ALERT_STATE?.get!=="function"||typeof env.ALERT_STATE?.put!=="function"||
     !Number.isSafeInteger(now))throw Error("withdrawal_monitor_not_configured");
  const healthy=await readHealth(env,fetcher);
  let previous;
  try{previous=await env.ALERT_STATE.get(STATE_KEY,"json");}
  catch{throw Error("withdrawal_monitor_state_unavailable");}
  if(previous!==null&&previous!==undefined&&!validState(previous,now))throw Error("withdrawal_monitor_state_invalid");
  if(previous===undefined)previous=null;
  let resumedKind=null;

  if(previous?.healthy===false&&previous.pendingSlot!==undefined&&previous.pendingSlot!==null){
    const kind=previous.pendingKind??"unhealthy";
    if(now-previous.pendingAt>=SAFE_RETRY_MS)throw Error("withdrawal_alert_review_required");
    await send(env,kind,previous.pendingSlot,fetcher);
    resumedKind=kind;
    if(kind==="recovered"){
      await env.ALERT_STATE.put(STATE_KEY,JSON.stringify({healthy:true,lastAlertAt:null}));
      previous={healthy:true,lastAlertAt:null};
    }else{
      await env.ALERT_STATE.put(STATE_KEY,JSON.stringify(completedFailure(now)));
      previous=completedFailure(now);
    }
  }

  if(healthy){
    if(previous===null){
      await env.ALERT_STATE.put(STATE_KEY,JSON.stringify({healthy:true,lastAlertAt:null}));
      return "healthy";
    }
    if(previous?.healthy===true)return "healthy";
    const slot=Math.floor(now/HOUR)*HOUR;
    await env.ALERT_STATE.put(STATE_KEY,JSON.stringify(pendingFailure(previous?.lastAlertAt??now,"recovered",slot,now)));
    await send(env,"recovered",slot,fetcher);
    await env.ALERT_STATE.put(STATE_KEY,JSON.stringify({healthy:true,lastAlertAt:null}));
    return "recovered";
  }
  if(resumedKind==="unhealthy")return "alerted";
  if(previous?.healthy===false&&now-previous.lastAlertAt<HOUR)return "cooldown";
  const slot=Math.floor(now/HOUR)*HOUR;
  await env.ALERT_STATE.put(STATE_KEY,JSON.stringify(pendingFailure(now,"unhealthy",slot,now)));
  await send(env,"unhealthy",slot,fetcher);
  await env.ALERT_STATE.put(STATE_KEY,JSON.stringify(completedFailure(now)));
  return "alerted";
}
export default {
  fetch(){return new Response(null,{status:404});},
  async scheduled(controller,env){await runWithdrawalMonitor(env,fetch,controller.scheduledTime);}
};
