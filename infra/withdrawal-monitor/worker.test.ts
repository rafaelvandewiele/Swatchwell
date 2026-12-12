import {describe,it,expect,vi} from "vitest";
import {createWithdrawalMonitorHealthHandler} from "../../supabase/functions/_shared/withdrawal-monitor-health.mjs";
import monitor,{runWithdrawalMonitor} from "./worker.mjs";
const token="a".repeat(64),now=1797081600000;
const request=(t=token,method="GET")=>new Request("https://fixture.invalid/health",{method,headers:{Authorization:"Bearer "+t}});
function fixture(){
 let state:any=null;
 const send=vi.fn().mockResolvedValue(undefined),get=vi.fn(async()=>state),put=vi.fn(async(_key:string,value:string)=>{state=JSON.parse(value)});
 return {env:{MONITOR_TOKEN:token,ALERT_STATE:{get,put},EMAIL:{send}},send,get,put};
}
const good=vi.fn(async()=>Response.json({healthy:true}));
const bad=vi.fn(async()=>Response.json({healthy:false},{status:503}));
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
     .mockResolvedValueOnce({data:true,error:null}).mockRejectedValueOnce(Error("private"));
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
describe("independent Cloudflare withdrawal monitor",()=>{
 it("establishes a healthy baseline, uses the fixed endpoint and exposes no public trigger",async()=>{
   const f=fixture(),fetcher=vi.fn(async()=>Response.json({healthy:true}));
   expect(await runWithdrawalMonitor(f.env,fetcher,now)).toBe("healthy");
   expect(await runWithdrawalMonitor(f.env,fetcher,now+120000)).toBe("healthy");
   expect(f.send).not.toHaveBeenCalled();expect(f.put).toHaveBeenCalledTimes(1);
   expect(fetcher.mock.calls[0][0]).toBe("https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/withdrawal-monitor-health");
   expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer "+token);
   expect(monitor.fetch().status).toBe(404);
 });
 it("alerts immediately on failure, suppresses repeats for an hour, then reports recovery",async()=>{
   const f=fixture();
   expect(await runWithdrawalMonitor(f.env,good,now)).toBe("healthy");
   expect(await runWithdrawalMonitor(f.env,bad,now+120000)).toBe("alerted");
   expect(await runWithdrawalMonitor(f.env,bad,now+240000)).toBe("cooldown");
   expect(await runWithdrawalMonitor(f.env,bad,now+3720000)).toBe("alerted");
   expect(await runWithdrawalMonitor(f.env,good,now+3840000)).toBe("recovered");
   expect(f.send).toHaveBeenCalledTimes(3);
   expect(f.send.mock.calls[0][0]).toMatchObject({from:"monitor@alerts.swatchwell.app",to:"swatchwell@veyca.dev"});
   expect(JSON.stringify(f.send.mock.calls)).not.toContain(token);
 });
 it("treats malformed, unauthorized and unreachable health as failure",async()=>{
   for(const fetcher of [async()=>Response.json({healthy:true,unexpected:"private"}),async()=>new Response(null,{status:401}),async()=>{throw Error("offline")}]) {
     const f=fixture();expect(await runWithdrawalMonitor(f.env,fetcher,now)).toBe("alerted");
   }
 });
 it("does not suppress a failed send and bounds alerts during state storage outages",async()=>{
   const f=fixture();f.send.mockRejectedValueOnce(Error("provider error"));
   await expect(runWithdrawalMonitor(f.env,bad,now)).rejects.toThrow("withdrawal_alert_send_failed");
   expect(f.put).not.toHaveBeenCalled();
   expect(await runWithdrawalMonitor(f.env,bad,now+120000)).toBe("alerted");
   const g=fixture();g.get.mockRejectedValue(Error("KV unavailable"));
   const slot=Math.floor(now/1800000)*1800000;
   await expect(runWithdrawalMonitor(g.env,bad,slot+120000)).rejects.toThrow("withdrawal_monitor_state_unavailable");
   expect(g.send).not.toHaveBeenCalled();
   await expect(runWithdrawalMonitor(g.env,bad,slot)).rejects.toThrow("withdrawal_monitor_state_unavailable");
   expect(g.send).toHaveBeenCalledTimes(1);
 });
});
