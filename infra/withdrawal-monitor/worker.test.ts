import {describe,it,expect,vi} from "vitest";
import {createWithdrawalMonitorHealthHandler} from "../../supabase/functions/_shared/withdrawal-monitor-health.mjs";
import monitor,{runWithdrawalMonitor} from "./worker.mjs";
const token="a".repeat(64),now=1797081600000;
const HEALTH_URL="https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/withdrawal-monitor-health";
const SENDER_URL="https://api.sender.net/v2/message/send";
const request=(t=token,method="GET")=>new Request("https://fixture.invalid/health",{method,headers:{Authorization:"Bearer "+t}});
function fixture(){
 let state:any=null;
 const get=vi.fn(async()=>state),put=vi.fn(async(_key:string,value:string)=>{state=JSON.parse(value)});
 return {env:{MONITOR_TOKEN:token,SENDER_API_TOKEN:"fixture-sender-token",ALERT_STATE:{get,put}},get,put};
}
function transport(healthy:boolean,providerOk=true){
 const calls:any[]=[];
 const fetcher=vi.fn(async(input:any,init:any)=>{
   calls.push([String(input),init]);
   if(String(input)===HEALTH_URL)return Response.json({healthy});
   if(String(input)===SENDER_URL)return Response.json(providerOk?{success:true,message:"Email sent",emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"}:{success:false,message:"synthetic error"},{status:providerOk?200:503});
   throw Error("Unexpected request");
 });
 return {fetcher,calls};
}
describe("independent withdrawal health endpoint",()=>{
 it("rejects unauthorized and unconfigured calls without privileged access",async()=>{
   const admin=vi.fn(()=>({rpc:vi.fn()}));
   const handler=createWithdrawalMonitorHealthHandler(admin,()=>token);
   expect((await handler(request("b".repeat(64)))).status).toBe(401);
   expect((await handler(request(token,"POST"))).status).toBe(405);
   expect((await createWithdrawalMonitorHealthHandler(admin,()=>undefined)(request())).status).toBe(503);
   expect(admin).not.toHaveBeenCalled();
 });
 it("returns only a noncacheable boolean and fails closed on uncertain DB results",async()=>{
   const rpc=vi.fn().mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:true,error:null})
     .mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:false,error:null})
     .mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:true,error:{private:"not returned"}})
     .mockResolvedValueOnce({data:true,error:null}).mockRejectedValueOnce(Error("offline"));
   const handler=createWithdrawalMonitorHealthHandler(()=>({rpc}),()=>token);
   for(const expected of [200,503,503,503]){
     const r=await handler(request());
     expect(r.status).toBe(expected);expect(await r.json()).toEqual({healthy:expected===200});
     expect(r.headers.get("cache-control")).toBe("no-store");
   }
   expect(rpc).toHaveBeenCalledWith("withdrawal_monitor_health");
   expect(rpc).toHaveBeenCalledWith("contract_notice_health");
 });
});
describe("independent Sender withdrawal monitor",()=>{
 it("establishes a healthy baseline, uses the fixed endpoint and exposes no public trigger",async()=>{
   const f=fixture(),t=transport(true);
   expect(await runWithdrawalMonitor(f.env,t.fetcher,now)).toBe("healthy");
   expect(await runWithdrawalMonitor(f.env,t.fetcher,now+120000)).toBe("healthy");
   expect(t.calls.filter(([url])=>url===SENDER_URL)).toHaveLength(0);expect(f.put).toHaveBeenCalledTimes(1);
   expect(t.calls[0][0]).toBe(HEALTH_URL);
   expect(t.calls[0][1].headers.Authorization).toBe("Bearer "+token);
   expect(monitor.fetch().status).toBe(404);
 });
 it("alerts immediately on failure, suppresses repeats for an hour, then reports recovery",async()=>{
   const f=fixture(),t=transport(false);
   expect(await runWithdrawalMonitor(f.env,t.fetcher,now)).toBe("alerted");
   expect(await runWithdrawalMonitor(f.env,t.fetcher,now+120000)).toBe("cooldown");
   expect(await runWithdrawalMonitor(f.env,t.fetcher,now+3720000)).toBe("alerted");
   const recovery=transport(true);
   expect(await runWithdrawalMonitor(f.env,recovery.fetcher,now+3840000)).toBe("recovered");
   const sent=t.calls.filter(([url])=>url===SENDER_URL).concat(recovery.calls.filter(([url])=>url===SENDER_URL));
   expect(sent).toHaveLength(3);
   const payload=JSON.parse(sent[0][1].body);
   expect(payload).toMatchObject({from:{email:"no-reply@swatchwell.app",name:"Swatchwell"},to:{email:"swatchwell@veyca.dev"}});
   expect(new Headers(sent[0][1].headers).get("Idempotency-Key")).toContain("swatchwell-monitor-unhealthy-");
   expect(f.put).toHaveBeenCalledTimes(5);
   expect(JSON.stringify(sent)).not.toContain(token);
 });
 it("treats malformed, unauthorized and unreachable health as failure",async()=>{
   for(const fetcher of [
     vi.fn(async(input:any)=>String(input)===HEALTH_URL?Response.json({healthy:true,unexpected:"private"}):Response.json({success:true,emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"})),
     vi.fn(async(input:any)=>String(input)===HEALTH_URL?new Response(null,{status:401}):Response.json({success:true,emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"})),
     vi.fn(async(input:any)=>{if(String(input)===HEALTH_URL)throw Error("offline");return Response.json({success:true,emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"});})
   ]){
     const f=fixture();
     expect(await runWithdrawalMonitor(f.env,fetcher,now)).toBe("alerted");
   }
 });
 it("reuses the exact pending attempt after uncertain responses and stops before idempotency expires",async()=>{
   const f=fixture(),failed=transport(false,false);
   await expect(runWithdrawalMonitor(f.env,failed.fetcher,now)).rejects.toThrow("withdrawal_alert_send_failed");
   expect(f.put).toHaveBeenCalledTimes(1);
   const pending=f.put.mock.calls[0][1];
   const sameBody=transport(false);
   expect(await runWithdrawalMonitor(f.env,sameBody.fetcher,now+30*60000)).toBe("alerted");
   const requests=sameBody.calls.filter(([url])=>url===SENDER_URL);
   expect(requests).toHaveLength(1);
   expect(new Headers(requests[0][1].headers).get("Idempotency-Key")).toContain("swatchwell-monitor-unhealthy-");
   expect(JSON.parse(requests[0][1].body).text).toContain(new Date(Math.floor(now/3600000)*3600000).toISOString());
   expect(f.put.mock.calls[0][1]).toBe(pending);
   const state=f.put.mock.calls.at(-1)?.[1];
   expect(JSON.parse(state!)).toMatchObject({healthy:false,pendingSlot:null,pendingAt:null});
 });
 it("reuses an uncertain recovery message with the same body and key",async()=>{
   const f=fixture(),down=transport(false);
   expect(await runWithdrawalMonitor(f.env,down.fetcher,now)).toBe("alerted");
   const failedRecovery=transport(true,false);
   await expect(runWithdrawalMonitor(f.env,failedRecovery.fetcher,now+62*60000)).rejects.toThrow("withdrawal_alert_send_failed");
   const sentBefore=failedRecovery.calls.filter(([url])=>url===SENDER_URL)[0][1];
   const recovered=transport(true);
   expect(await runWithdrawalMonitor(f.env,recovered.fetcher,now+72*60000)).toBe("healthy");
   const sentAfter=recovered.calls.filter(([url])=>url===SENDER_URL)[0][1];
   expect(sentAfter.body).toBe(sentBefore.body);
   expect(new Headers(sentAfter.headers).get("Idempotency-Key")).toBe(new Headers(sentBefore.headers).get("Idempotency-Key"));
 });
 it("fails closed when the state store is unavailable or the uncertain retry window expired",async()=>{
   const g=fixture();g.get.mockRejectedValue(Error("KV unavailable"));
   const slot=Math.floor(now/1800000)*1800000;
   const stateFailure=transport(false);
   await expect(runWithdrawalMonitor(g.env,stateFailure.fetcher,slot+120000)).rejects.toThrow("withdrawal_monitor_state_unavailable");
   expect(g.put).not.toHaveBeenCalled();
   expect(stateFailure.calls.filter(([url])=>url===SENDER_URL)).toHaveLength(0);

   const stale=fixture();
   await stale.env.ALERT_STATE.put("withdrawal-monitor-v1",JSON.stringify({healthy:false,lastAlertAt:now,pendingKind:"unhealthy",pendingSlot:now,pendingAt:now}));
   const staleTransport=transport(false);
   await expect(runWithdrawalMonitor(stale.env,staleTransport.fetcher,now+56*60000)).rejects.toThrow("withdrawal_alert_review_required");
   expect(staleTransport.calls.filter(([url])=>url===SENDER_URL)).toHaveLength(0);
 });
});
