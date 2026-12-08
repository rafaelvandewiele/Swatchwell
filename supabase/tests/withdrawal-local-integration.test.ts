import {describe,it,expect} from "vitest";
import {createClient} from "@supabase/supabase-js";
import {validateWithdrawal,receiptText,withdrawalCopy} from "../functions/_shared/withdrawal.mjs";
import {withdrawalArgs,sendWithdrawalAcknowledgement} from "../functions/_shared/withdrawal-outbox.mjs";

// A disposable Supabase stack is mandatory; the Resend transport is synthetic.
const enabled=process.env.SWATCHWELL_LOCAL_INTEGRATION==="1"&&process.env.SWATCHWELL_LOCAL_WITHDRAWAL==="1";
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function clients(){
  const url=process.env.SWATCHWELL_LOCAL_URL!,parsed=new URL(url);
  if(parsed.protocol!=="http:"||!["localhost","127.0.0.1","[::1]"].includes(parsed.hostname)||parsed.username||parsed.password)throw Error("Disposable loopback Supabase required");
  const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
  if(!anon||!service||anon===service)throw Error("Separate local keys required");
  return {admin:createClient(url,service,options),writer:createClient(url,service,options),anonymous:createClient(url,anon,options),user:createClient(url,anon,options)};
}
function fixture(email="withdrawal-"+crypto.randomUUID()+"@example.invalid"){
  const payload=validateWithdrawal({id:crypto.randomUUID(),language:"en",name:"Synthetic Consumer",contract:"INV-LOCAL-001",email,confirmed:true});
  if(!payload)throw Error("Invalid synthetic fixture");
  return payload;
}
function body(payload:ReturnType<typeof fixture>,submittedAt:string,subject=withdrawalCopy.en.subject){
  return JSON.stringify({from:"Swatchwell <swatchwell@veyca.dev>",to:[payload.email],subject,text:receiptText(payload,submittedAt,withdrawalCopy)});
}
type Client=ReturnType<typeof createClient>;
async function record(client:Client,payload:ReturnType<typeof fixture>){
  const result=await client.rpc("record_withdrawal_request",withdrawalArgs(payload));
  expect(result.error).toBeNull();return result.data;
}
async function claim(client:Client,payload:ReturnType<typeof fixture>,receiptBody:string){
  const result=await client.rpc("claim_withdrawal_receipt",{...withdrawalArgs(payload),p_receipt_body:receiptBody});
  expect(result.error).toBeNull();return result.data;
}
describe.skipIf(!enabled)("local withdrawal intake and receipt concurrency",()=>{
  it("isolates declarations and serializes concurrent exact/conflicting replays and receipt claims",async()=>{
    const {admin,writer,anonymous,user}=clients();
    const payload=fixture(),args=withdrawalArgs(payload);
    const email="local-auth-"+crypto.randomUUID()+"@example.com",password="LocalOnly-"+crypto.randomUUID()+"!";
    expect((await admin.auth.admin.createUser({email,password,email_confirm:true})).error).toBeNull();
    expect((await user.auth.signInWithPassword({email,password})).error).toBeNull();
    for(const client of [anonymous,user]){
      expect((await client.from("withdrawal_requests").select("id")).error).not.toBeNull();
      expect((await client.rpc("record_withdrawal_request",args)).error).not.toBeNull();
      expect((await client.rpc("claim_withdrawal_receipt",{...args,p_receipt_body:"{}"})).error).not.toBeNull();
      expect((await client.rpc("finish_withdrawal_receipt",{p_id:payload.id,p_claim:new Date().toISOString(),p_provider_id:"fixture"})).error).not.toBeNull();
      expect((await client.rpc("list_withdrawal_receipt_candidates")).error).not.toBeNull();
      expect((await client.rpc("withdrawal_queue_health")).error).not.toBeNull();
    }
    const [a,b]=await Promise.all([record(admin,payload),record(writer,payload)]);
    expect(a.status).toBe("recorded");expect(a.id).toBe(payload.id);expect(b).toEqual(a);
    expect(Number.isFinite(Date.parse(a.submitted_at))).toBe(true);
    const changed={...payload,contract:"INV-OTHER"};
    expect(await record(writer,changed)).toEqual({status:"conflict"});
    const competing=fixture(),other={...competing,name:"Different Consumer"};
    const conflicts=await Promise.all([record(admin,competing),record(writer,other)]);
    expect(conflicts.map(x=>x.status).sort()).toEqual(["conflict","recorded"]);
    expect(conflicts.find(x=>x.status==="conflict")).toEqual({status:"conflict"});
    const read=async()=>{
      const result=await admin.from("withdrawal_requests").select("*").eq("id",payload.id).single();
      expect(result.error).toBeNull();return result.data;
    };
    const exact=body(payload,a.submitted_at),alternate=body(payload,a.submitted_at,"Later template");
    const wrong=JSON.stringify({...JSON.parse(exact),to:["other@example.invalid"]});
    expect(await claim(admin,payload,wrong)).toEqual({status:"pending"});
    expect(await read()).toMatchObject({receipt_attempts:0,receipt_body:null});
    const leases=await Promise.all([claim(admin,payload,exact),claim(writer,payload,alternate)]);
    expect(leases.map(x=>x.status).sort()).toEqual(["claimed","pending"]);
    const first=leases.find(x=>x.status==="claimed");
    const frozen=first.receipt_body;
    expect([exact,alternate]).toContain(frozen);
    expect(await read()).toMatchObject({receipt_attempts:1,receipt_body:frozen,submitted_at:a.submitted_at});
    expect(await claim(writer,changed,exact)).toEqual({status:"conflict"});
    // Expire only this synthetic lease, then run the actual shared sender.
    expect((await admin.from("withdrawal_requests").update({receipt_claimed_at:new Date(Date.now()-61000).toISOString()}).eq("id",payload.id)).error).toBeNull();
    let sends=0;
    const fakeProvider:typeof fetch=async(input,init)=>{
      sends++;
      expect(String(input)).toBe("https://api.resend.com/emails");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture-only");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("swatchwell-withdrawal-"+payload.id);
      expect(init?.body).toBe(frozen);
      return new Response(JSON.stringify({id:"synthetic_receipt"}),{status:200});
    };
    const deliveries=await Promise.all([sendWithdrawalAcknowledgement(admin,"fixture-only",payload,a.submitted_at,fakeProvider),sendWithdrawalAcknowledgement(writer,"fixture-only",payload,a.submitted_at,fakeProvider)]);
    expect(deliveries).toContain("accepted");expect(sends).toBe(1);
    expect((await admin.rpc("finish_withdrawal_receipt",{p_id:payload.id,p_claim:first.claim,p_provider_id:"stale"})).data).toBe(false);
    expect(await read()).toMatchObject({receipt_status:"accepted",receipt_provider_id:"synthetic_receipt",receipt_body:frozen,receipt_attempts:2,submitted_at:a.submitted_at});
    expect(await record(admin,payload)).toMatchObject({status:"recorded",submitted_at:a.submitted_at,receipt_status:"accepted"});
    expect(await sendWithdrawalAcknowledgement(writer,"fixture-only",payload,a.submitted_at,fakeProvider)).toBe("accepted");
    expect(sends).toBe(1);
  },90000);
  it("keeps a durable declaration pending when per-recipient acknowledgement quota is exhausted",async()=>{
    const {admin,writer}=clients(),email="quota-"+crypto.randomUUID()+"@example.invalid";
    const declarations=[fixture(email),fixture(email),fixture(email),fixture(email)];
    const rows=await Promise.all(declarations.map(p=>record(admin,p)));
    expect(rows.every(x=>x.status==="recorded")).toBe(true);
    const claims=await Promise.all(declarations.map((p,i)=>claim(i%2?writer:admin,p,body(p,rows[i].submitted_at))));
    expect(claims.filter(x=>x.status==="claimed")).toHaveLength(3);
    expect(claims.filter(x=>x.status==="pending")).toHaveLength(1);
    const index=claims.findIndex(x=>x.status==="pending"),pending=declarations[index];
    const request=await admin.from("withdrawal_requests").select("receipt_status,receipt_attempts,submitted_at,receipt_body").eq("id",pending.id).single();
    expect(request.error).toBeNull();expect(request.data).toMatchObject({receipt_status:"pending",receipt_attempts:0,receipt_body:null,submitted_at:rows[index].submitted_at});
    expect(await record(writer,pending)).toMatchObject({status:"recorded",submitted_at:rows[index].submitted_at});
    const candidates=await admin.rpc("list_withdrawal_receipt_candidates");
    expect(candidates.error).toBeNull();expect(candidates.data.some((x:{id:string})=>x.id===pending.id)).toBe(false);
    // An old, blocked fixture must remain visible in aggregate operator health.
    expect((await admin.from("withdrawal_requests").update({submitted_at:new Date(Date.now()-6*60000).toISOString()}).eq("id",pending.id)).error).toBeNull();
    const health=await admin.rpc("withdrawal_queue_health");
    expect(health.error).toBeNull();expect(health.data.overdue_receipts).toBeGreaterThanOrEqual(1);
    expect(health.data.pending_review).toBeGreaterThanOrEqual(4);
  },90000);
  it("atomically limits new declarations while preserving an exact replay at the limit",async()=>{
    const {admin,writer}=clients(),email="intake-quota-"+crypto.randomUUID()+"@example.invalid";
    const declarations=Array.from({length:11},()=>fixture(email));
    const results=await Promise.all(declarations.map((p,i)=>record(i%2?writer:admin,p)));
    expect(results.filter(x=>x.status==="recorded")).toHaveLength(10);
    expect(results.filter(x=>x.status==="rate_limited")).toHaveLength(1);
    const accepted=results.findIndex(x=>x.status==="recorded"),denied=results.findIndex(x=>x.status==="rate_limited");
    expect(await record(writer,declarations[accepted])).toEqual(results[accepted]);
    expect(await record(writer,{...declarations[accepted],contract:"DIFFERENT"})).toEqual({status:"conflict"});
    const notRecorded=await admin.from("withdrawal_requests").select("id").eq("id",declarations[denied].id).maybeSingle();
    expect(notRecorded.error).toBeNull();expect(notRecorded.data).toBeNull();
    expect((await admin.from("withdrawal_requests").update({submitted_at:new Date(Date.now()-61*60000).toISOString()}).eq("id",declarations[accepted].id)).error).toBeNull();
    expect(await record(writer,declarations[denied])).toMatchObject({status:"recorded"});
  },90000);
});
