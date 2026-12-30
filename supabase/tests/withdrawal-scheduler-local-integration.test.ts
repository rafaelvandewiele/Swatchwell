import {describe,it,expect} from "vitest";
import {createClient} from "@supabase/supabase-js";
import {createWithdrawalWorker} from "../functions/withdrawal-receipt-worker/handler";

const enabled=process.env.SWATCHWELL_LOCAL_INTEGRATION==="1"&&process.env.SWATCHWELL_LOCAL_WITHDRAWAL==="1";
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function clients(){
  const url=process.env.SWATCHWELL_LOCAL_URL!,parsed=new URL(url);
  if(parsed.protocol!=="http:"||!["localhost","127.0.0.1","[::1]"].includes(parsed.hostname)||parsed.username||parsed.password)throw Error("Disposable loopback Supabase required");
  const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
  if(!anon||!service||anon===service)throw Error("Separate local keys required");
  return {url,service,admin:createClient(url,service,options),writer:createClient(url,service,options),anonymous:createClient(url,anon,options)};
}
type Client=ReturnType<typeof createClient>;
async function issue(client:Client,expired=false){
  const r=await client.rpc("fixture_issue_withdrawal_scheduler_ticket",{p_expired:expired});
  expect(r.error).toBeNull();expect(r.data.proof).toMatch(/^[a-f0-9]{64}$/);return r.data as {id:string;proof:string};
}
async function read(client:Client,id:string){
  const r=await client.rpc("fixture_read_withdrawal_scheduler_run",{p_id:id});
  expect(r.error).toBeNull();return r.data;
}
const claimArgs=(t:{id:string;proof:string})=>({p_id:t.id,p_proof:t.proof});
const finishArgs=(t:{id:string;proof:string})=>({...claimArgs(t),p_outcome:"ok",p_configured:true,p_pending:0,p_overdue:0,p_review:0});
describe.skipIf(!enabled)("local withdrawal scheduler ticket integration",()=>{
  it("uses the actual service-role-only RPCs; exactly one concurrent claim and completion succeeds",async()=>{
    const {admin,writer,anonymous}=clients(),t=await issue(admin);
    expect((await anonymous.rpc("claim_withdrawal_scheduler_ticket",claimArgs(t))).error).not.toBeNull();
    expect((await anonymous.rpc("finish_withdrawal_scheduler_ticket",finishArgs(t))).error).not.toBeNull();
    expect((await anonymous.rpc("fixture_issue_withdrawal_scheduler_ticket",{p_expired:false})).error).not.toBeNull();
    expect((await admin.rpc("finish_withdrawal_scheduler_ticket",finishArgs(t))).data).toBe(false);
    expect((await admin.rpc("claim_withdrawal_scheduler_ticket",{p_id:t.id,p_proof:"f".repeat(64)})).data).toBe(false);
    const claims=await Promise.all([admin.rpc("claim_withdrawal_scheduler_ticket",claimArgs(t)),writer.rpc("claim_withdrawal_scheduler_ticket",claimArgs(t))]);
    expect(claims.every(r=>!r.error)).toBe(true);
    expect(claims.filter(r=>r.data===true)).toHaveLength(1);
    expect(claims.filter(r=>r.data===false)).toHaveLength(1);
    const completions=await Promise.all([admin.rpc("finish_withdrawal_scheduler_ticket",finishArgs(t)),writer.rpc("finish_withdrawal_scheduler_ticket",finishArgs(t))]);
    expect(completions.every(r=>!r.error)).toBe(true);expect(completions.filter(r=>r.data===true)).toHaveLength(1);
    expect((await read(admin,t.id))).toMatchObject({outcome:"ok",configured:true,pending_receipts:0,overdue_receipts:0});
    expect((await admin.rpc("claim_withdrawal_scheduler_ticket",claimArgs(t))).data).toBe(false);
    const expired=await issue(admin,true);
    const denied=await admin.rpc("claim_withdrawal_scheduler_ticket",claimArgs(expired));expect(denied.error).toBeNull();expect(denied.data).toBe(false);
  },30000);
  it("runs the real handler with local database tickets, records disabled readiness and hides all queue details",async()=>{
    const {admin,url,service}=clients();
    const env:Record<string,string|undefined>={SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:service,
      WITHDRAWAL_WORKER_SECRET:"fixture-worker-secret-32-characters-only",WITHDRAWAL_TURNSTILE_SECRET:"fixture-challenge",
      SENDER_API_TOKEN:"fixture-sender",WITHDRAWAL_ENABLED:"false",WITHDRAWAL_WORKER_ENABLED:"false"};
    const denyNetwork:typeof fetch=async()=>{throw Error("No external provider access in scheduler fixture");};
    const worker=createWithdrawalWorker(createClient,name=>env[name],denyNetwork);
    const send=(t:{id:string;proof:string})=>worker(new Request("https://fixture.invalid/worker",{method:"POST",headers:{"X-Swatchwell-Withdrawal-Ticket":t.id+"."+t.proof}}));
    const first=await issue(admin),disabled=await send(first);
    expect(disabled.status).toBe(503);expect(await disabled.json()).toEqual({ok:false});
    expect(await read(admin,first.id)).toMatchObject({outcome:"disabled",configured:true,pending_receipts:null});
    expect((await send(first)).status).toBe(401);
    env.WITHDRAWAL_WORKER_ENABLED="true";delete env.WITHDRAWAL_TURNSTILE_SECRET;
    const second=await issue(admin),results=await Promise.all([send(second),send(second)]);
    expect(results.map(x=>x.status).sort()).toEqual([200,401]);
    expect(await results.find(x=>x.status===200)!.json()).toEqual({ok:true});
    expect(await read(admin,second.id)).toMatchObject({outcome:"ok",configured:false,pending_receipts:0,overdue_receipts:0,pending_review:0});
  },30000);
});
