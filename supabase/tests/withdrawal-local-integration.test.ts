import {describe,it,expect} from "vitest";
import {createClient} from "@supabase/supabase-js";
import {createWithdrawalHandler} from "../functions/submit-withdrawal/handler";
import {createWithdrawalWorker} from "../functions/withdrawal-receipt-worker/handler";
import {validateWithdrawal,receiptText,withdrawalCopy} from "../functions/_shared/withdrawal.mjs";
import {withdrawalArgs,sendWithdrawalAcknowledgement} from "../functions/_shared/withdrawal-outbox.mjs";

// A disposable Supabase stack is mandatory; the Sender transport is synthetic.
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
  return JSON.stringify({from:{email:"no-reply@swatchwell.app",name:"Swatchwell"},to:{email:payload.email},subject,text:receiptText(payload,submittedAt,withdrawalCopy)});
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
  it("runs the real anonymous HTTP intake and secret-protected retry worker against local Supabase with synthetic providers",async()=>{
    const {admin}=clients(),payload=fixture();
    const env:Record<string,string>={SUPABASE_URL:process.env.SWATCHWELL_LOCAL_URL!,SUPABASE_SERVICE_ROLE_KEY:process.env.SWATCHWELL_LOCAL_SERVICE_KEY!,WITHDRAWAL_ENABLED:"true",WITHDRAWAL_WORKER_ENABLED:"true",WITHDRAWAL_TURNSTILE_SECRET:"fixture-challenge-secret",WITHDRAWAL_WORKER_SECRET:"fixture-worker-secret-32-characters-only",SENDER_API_TOKEN:"fixture-sender-key"};
    let checks=0,sendAttempts=0,providerAvailable=false;
    const proofs=new Map<string,{id:string;hostname:string;action:string}>(),used=new Set<string>(),bodies:string[]=[],idempotency:string[]=[];
    const proof=(id=payload.id,hostname="swatchwell.app",action="withdrawal")=>{
      const token="fixture-"+crypto.randomUUID();proofs.set(token,{id,hostname,action});return token;
    };
    const external:typeof fetch=async(input,init)=>{
      expect(init?.redirect).toBe("error");
      if(String(input)==="https://challenges.cloudflare.com/turnstile/v0/siteverify"){
        checks++;const body=JSON.parse(String(init?.body));
        expect(body.secret).toBe(env.WITHDRAWAL_TURNSTILE_SECRET);
        const binding=proofs.get(body.response);
        if(!binding||used.has(body.response))return Response.json({success:false});
        used.add(body.response);
        return Response.json({success:true,hostname:binding.hostname,action:binding.action,cdata:binding.id,challenge_ts:new Date().toISOString()});
      }
      if(String(input)==="https://api.sender.net/v2/message/send"){
        sendAttempts++;expect(new Headers(init?.headers).get("authorization")).toBe("Bearer "+env.SENDER_API_TOKEN);
        const body=String(init?.body);expect(JSON.parse(body).to).toEqual({email:payload.email});bodies.push(body);
        idempotency.push(new Headers(init?.headers).get("idempotency-key")??"");
        return Response.json(providerAvailable?{success:true,message:"Email sent",emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"}:{success:false,message:"synthetic outage"},{status:providerAvailable?200:503});
      }
      throw Error("Unexpected external request in isolated fixture");
    };
    const submit=createWithdrawalHandler(createClient,name=>env[name],external),worker=createWithdrawalWorker(createClient,name=>env[name],external);
    const send=(challenge:string,declaration:unknown=payload,origin:string|null="https://swatchwell.app",contentType="application/json")=>submit(new Request("https://fixture.invalid/submit",{method:"POST",headers:{...(origin?{Origin:origin}:{}),"Content-Type":contentType},body:JSON.stringify({declaration,challenge})}));
    const count=async()=>{const r=await admin.from("withdrawal_requests").select("id",{count:"exact",head:true}).eq("id",payload.id);expect(r.error).toBeNull();return r.count;};
    const availability=async()=>await (await submit(new Request("https://fixture.invalid/functions/v1/submit-withdrawal",{method:"GET"}))).json();
    env.WITHDRAWAL_ENABLED="false";expect(await availability()).toEqual({available:false});expect((await send(proof())).status).toBe(503);env.WITHDRAWAL_ENABLED="true";
    expect(await availability()).toEqual({available:true});
    const savedChallengeSecret=env.WITHDRAWAL_TURNSTILE_SECRET;delete env.WITHDRAWAL_TURNSTILE_SECRET;
    expect(await availability()).toEqual({available:false});env.WITHDRAWAL_TURNSTILE_SECRET=savedChallengeSecret;
    expect((await send(proof(),payload,"https://swatchwell.app.attacker.invalid")).status).toBe(403);
    expect((await send(proof(),payload,null)).status).toBe(403);
    expect((await send(proof(),payload,"https://swatchwell.app","text/plain")).status).toBe(415);
    expect((await send(proof(),{...payload,untrusted:"extra"})).status).toBe(400);
    expect(checks).toBe(0);
    for(const bad of ["unknown-proof",proof(crypto.randomUUID()),proof(payload.id,"swatchwell.veyca.dev"),proof(payload.id,"swatchwell.app","login")])expect((await send(bad)).status).toBe(400);
    expect(await count()).toBe(0);expect(sendAttempts).toBe(0);
    const token=proof(),first=await send(token);expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");expect(first.headers.get("access-control-allow-origin")).toBe("https://swatchwell.app");
    const recorded=await first.json();expect(recorded).toMatchObject({id:payload.id,acknowledgement:"pending"});
    expect(Number.isFinite(Date.parse(recorded.submittedAt))).toBe(true);
    expect((await send(token)).status).toBe(400);expect(await count()).toBe(1);
    const conflicting=await send(proof(),{...payload,contract:"OTHER"});expect(conflicting.status).toBe(409);expect(await conflicting.json()).toEqual({error:"submission_not_confirmed"});
    const replay=await send(proof());expect(replay.status).toBe(200);expect(await replay.json()).toEqual(recorded);expect(sendAttempts).toBe(1);
    const row=await admin.from("withdrawal_requests").select("receipt_body,receipt_attempts,submitted_at").eq("id",payload.id).single();
    expect(row.error).toBeNull();expect(row.data).toMatchObject({receipt_body:bodies[0],receipt_attempts:1,submitted_at:recorded.submittedAt});
    // Simulate only the elapsed lease in this disposable database; the real
    // worker must send the stored body and retain the original timestamp.
    expect((await admin.from("withdrawal_requests").update({receipt_claimed_at:new Date(Date.now()-61000).toISOString()}).eq("id",payload.id)).error).toBeNull();
    const work=(secret:string)=>worker(new Request("https://fixture.invalid/worker",{method:"POST",headers:{Authorization:"Bearer "+secret}}));
    expect((await work("incorrect")).status).toBe(401);expect(sendAttempts).toBe(1);
    env.WITHDRAWAL_WORKER_ENABLED="false";expect((await work(env.WITHDRAWAL_WORKER_SECRET)).status).toBe(503);
    env.WITHDRAWAL_WORKER_ENABLED="true";env.WITHDRAWAL_ENABLED="false";providerAvailable=true;
    const delivered=await work(env.WITHDRAWAL_WORKER_SECRET);expect(delivered.status).toBe(200);
    const stats=await delivered.json();expect(stats.accepted).toBe(1);expect(JSON.stringify(stats)).not.toContain(payload.email);
    expect(sendAttempts).toBe(2);expect(bodies[1]).toBe(bodies[0]);expect(idempotency).toEqual(["swatchwell-withdrawal-"+payload.id,"swatchwell-withdrawal-"+payload.id]);
    expect((await work(env.WITHDRAWAL_WORKER_SECRET)).status).toBe(200);expect(sendAttempts).toBe(2);
    env.WITHDRAWAL_ENABLED="true";
    const finished=await send(proof(payload.id,"swatchwell.veyca.dev"),payload,"https://swatchwell.veyca.dev");
    expect(finished.status).toBe(200);expect(await finished.json()).toEqual({...recorded,acknowledgement:"accepted"});expect(sendAttempts).toBe(2);
    expect(await count()).toBe(1);
  },90000);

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
      expect(String(input)).toBe("https://api.sender.net/v2/message/send");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture-only-sender-token");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("swatchwell-withdrawal-"+payload.id);
      expect(init?.body).toBe(frozen);
      return new Response(JSON.stringify({success:true,message:"Email sent",emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"}),{status:200});
    };
    const deliveries=await Promise.all([sendWithdrawalAcknowledgement(admin,"fixture-only-sender-token",payload,a.submitted_at,fakeProvider),sendWithdrawalAcknowledgement(writer,"fixture-only-sender-token",payload,a.submitted_at,fakeProvider)]);
    expect(deliveries).toContain("accepted");expect(sends).toBe(1);
    expect((await admin.rpc("finish_withdrawal_receipt",{p_id:payload.id,p_claim:first.claim,p_provider_id:"stale"})).data).toBe(false);
    expect(await read()).toMatchObject({receipt_status:"accepted",receipt_provider_id:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ",receipt_body:frozen,receipt_attempts:2,submitted_at:a.submitted_at});
    expect(await record(admin,payload)).toMatchObject({status:"recorded",submitted_at:a.submitted_at,receipt_status:"accepted"});
    expect(await sendWithdrawalAcknowledgement(writer,"fixture-only-sender-token",payload,a.submitted_at,fakeProvider)).toBe("accepted");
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
  it("permits only verified administrators to read or transition cases and records a single audited transition under contention",async()=>{
    const {admin,anonymous,user,writer}=clients();
    const adminEmail="withdrawal-admin-fixture@example.invalid",password="LocalOnly-"+crypto.randomUUID()+"!";
    const created=await admin.auth.admin.createUser({email:adminEmail,password,email_confirm:true});
    expect(created.error).toBeNull();const actor=created.data.user!.id;
    const url=process.env.SWATCHWELL_LOCAL_URL!,key=process.env.SWATCHWELL_LOCAL_ANON_KEY!;
    const reviewer=createClient(url,key,options),reviewer2=createClient(url,key,options);
    expect((await reviewer.auth.signInWithPassword({email:adminEmail,password})).error).toBeNull();
    expect((await reviewer2.auth.signInWithPassword({email:adminEmail,password})).error).toBeNull();
    expect((await reviewer.rpc("is_admin")).data).toBe(true);
    const ordinaryEmail="withdrawal-ordinary-"+crypto.randomUUID()+"@example.invalid";
    const ordinary=await admin.auth.admin.createUser({email:ordinaryEmail,password,email_confirm:true});
    expect(ordinary.error).toBeNull();
    expect((await user.auth.signInWithPassword({email:ordinaryEmail,password})).error).toBeNull();
    const declaration=fixture(),original=await record(writer,declaration);
    const queueArgs={p_actor:actor,p_after_at:null,p_after_id:null};
    const reviewArgs={p_actor:actor,p_id:declaration.id,p_expected_status:"pending",p_next_status:"reviewed",p_resolution_confirmed:false};
    for(const client of [anonymous,user,admin]){
      expect((await client.rpc("admin_withdrawal_queue",queueArgs)).error).not.toBeNull();
      expect((await client.rpc("admin_withdrawal_transition",reviewArgs)).error).not.toBeNull();
    }
    expect((await user.rpc("admin_withdrawal_queue",{...queueArgs,p_actor:ordinary.data.user!.id})).error).not.toBeNull();
    expect((await reviewer.rpc("admin_withdrawal_queue",{...queueArgs,p_actor:ordinary.data.user!.id})).error).not.toBeNull();
    for(const client of [anonymous,user,reviewer]){
      expect((await client.from("withdrawal_requests").select("id")).error).not.toBeNull();
      expect((await client.from("withdrawal_review_events").select("id")).error).not.toBeNull();
    }
    const queue=await reviewer.rpc("admin_withdrawal_queue",queueArgs);
    expect(queue.error).toBeNull();
    const row=queue.data.find((r:{id:string})=>r.id===declaration.id);
    expect(row).toMatchObject({id:declaration.id,review_status:"pending",receipt_status:"pending",reviewed_at:null});
    expect(Object.keys(row).sort()).toEqual(["acknowledgement_email","consumer_name","contract_reference","id","language","receipt_status","review_status","reviewed_at","submitted_at"].sort());
    expect((await reviewer.rpc("admin_withdrawal_queue",{...queueArgs,p_after_at:original.submitted_at})).error).not.toBeNull();
    const after=await reviewer.rpc("admin_withdrawal_queue",{p_actor:actor,p_after_at:original.submitted_at,p_after_id:declaration.id});
    expect(after.error).toBeNull();expect(after.data.some((r:{id:string})=>r.id===declaration.id)).toBe(false);
    expect((await reviewer.rpc("admin_withdrawal_transition",{...reviewArgs,p_next_status:"resolved",p_resolution_confirmed:true})).error).not.toBeNull();
    const simultaneous=await Promise.all([reviewer.rpc("admin_withdrawal_transition",reviewArgs),reviewer2.rpc("admin_withdrawal_transition",reviewArgs)]);
    expect(simultaneous.every(r=>!r.error)).toBe(true);
    expect(simultaneous.map(r=>r.data.status).sort()).toEqual(["conflict","updated"]);
    const resolveArgs={...reviewArgs,p_expected_status:"reviewed",p_next_status:"resolved",p_resolution_confirmed:true};
    expect((await reviewer.rpc("admin_withdrawal_transition",{...resolveArgs,p_resolution_confirmed:false})).error).not.toBeNull();
    expect((await reviewer.rpc("admin_withdrawal_transition",resolveArgs)).data).toEqual({status:"updated",id:declaration.id,review_status:"resolved"});
    expect((await reviewer.rpc("admin_withdrawal_transition",resolveArgs)).data).toEqual({status:"conflict"});
    const history=await admin.from("withdrawal_review_events").select("actor_id,from_status,to_status,manual_resolution_confirmed,changed_at").eq("withdrawal_id",declaration.id).order("id");
    expect(history.error).toBeNull();expect(history.data).toHaveLength(2);
    expect(history.data?.[0]).toMatchObject({actor_id:actor,from_status:"pending",to_status:"reviewed",manual_resolution_confirmed:false});
    expect(history.data?.[1]).toMatchObject({actor_id:actor,from_status:"reviewed",to_status:"resolved",manual_resolution_confirmed:true});
    expect((await reviewer.from("withdrawal_review_events").delete().eq("withdrawal_id",declaration.id)).error).not.toBeNull();
    const final=await admin.from("withdrawal_requests").select("submitted_at,review_status,reviewed_at,resolved_at,receipt_status,receipt_attempts").eq("id",declaration.id).single();
    expect(final.error).toBeNull();expect(final.data).toMatchObject({submitted_at:original.submitted_at,review_status:"resolved",receipt_status:"pending",receipt_attempts:0});
    expect(Date.parse(final.data!.resolved_at)).toBeGreaterThanOrEqual(Date.parse(final.data!.reviewed_at));
    const remaining=await reviewer.rpc("admin_withdrawal_queue",queueArgs);
    expect(remaining.error).toBeNull();expect(remaining.data.some((r:{id:string})=>r.id===declaration.id)).toBe(false);
    // A provider event can arrive after a manual contract resolution.
    const frozen=body(declaration,original.submitted_at);
    const lease=await claim(admin,declaration,frozen);
    expect(lease.status).toBe("claimed");
    const provider=crypto.randomUUID();
    const eventArgs={p_provider_id:provider,p_email:declaration.email,p_sender:"swatchwell@veyca.dev",p_subject:JSON.parse(frozen).subject,p_event:"email.bounced"};
    expect((await admin.rpc("record_withdrawal_delivery",eventArgs)).data).toBe("ignored");
    const senderProviderId="ep2W4y-"+crypto.randomUUID();
    expect((await admin.rpc("finish_withdrawal_receipt",{p_id:declaration.id,p_claim:lease.claim,p_provider_id:senderProviderId})).data).toBe(true);
    expect((await admin.rpc("record_withdrawal_delivery",{...eventArgs,p_provider_id:senderProviderId})).data).toBe("ignored");
    const senderAccepted=await admin.from("withdrawal_requests").select("receipt_provider,receipt_delivery_status,receipt_delivery_changed_at").eq("id",declaration.id).single();
    expect(senderAccepted.error).toBeNull();expect(senderAccepted.data).toMatchObject({receipt_provider:"sender",receipt_delivery_status:"unconfirmed",receipt_delivery_changed_at:null});
    // Simulate an already accepted legacy row to keep its historical review path covered.
    expect((await admin.from("withdrawal_requests").update({receipt_provider:"resend_legacy",receipt_provider_id:provider}).eq("id",declaration.id)).error).toBeNull();
    expect((await admin.rpc("record_withdrawal_delivery",eventArgs)).data).toBe("recorded");
    for(const client of [anonymous,user,reviewer]){
      expect((await client.rpc("record_withdrawal_delivery",eventArgs)).error).not.toBeNull();
    }
    const deliveryQueue=await reviewer.rpc("admin_withdrawal_delivery_queue",queueArgs);
    expect(deliveryQueue.error).toBeNull();
    const late=deliveryQueue.data.find((r:{id:string})=>r.id===declaration.id);
    expect(late).toMatchObject({receipt_status:"accepted",receipt_delivery_status:"failed",review_status:"resolved",receipt_delivery_followup_at:null});
    expect(late.receipt_delivery_changed_at).toBeTruthy();
    expect(late).not.toHaveProperty("receipt_provider_id");
    const followupArgs={p_actor:actor,p_id:declaration.id,p_expected_changed_at:late.receipt_delivery_changed_at,p_confirmed:true};
    for(const client of [anonymous,user,admin]){
      expect((await client.rpc("admin_withdrawal_delivery_queue",queueArgs)).error).not.toBeNull();
      expect((await client.rpc("admin_withdrawal_delivery_followup",followupArgs)).error).not.toBeNull();
    }
    expect((await reviewer.rpc("admin_withdrawal_delivery_followup",{...followupArgs,p_confirmed:false})).error).not.toBeNull();
    expect((await reviewer.rpc("admin_withdrawal_delivery_followup",{...followupArgs,p_expected_changed_at:"2000-01-01T00:00:00Z"})).data).toBe("conflict");
    const followups=await Promise.all([reviewer.rpc("admin_withdrawal_delivery_followup",followupArgs),reviewer2.rpc("admin_withdrawal_delivery_followup",followupArgs)]);
    expect(followups.every(r=>!r.error)).toBe(true);expect(followups.map(r=>r.data).sort()).toEqual(["conflict","updated"]);
    const done=await admin.from("withdrawal_requests").select("submitted_at,review_status,resolved_at,receipt_delivery_status,receipt_delivery_followup_at,receipt_delivery_followup_actor").eq("id",declaration.id).single();
    expect(done.error).toBeNull();expect(done.data).toMatchObject({submitted_at:original.submitted_at,review_status:"resolved",resolved_at:final.data!.resolved_at,receipt_delivery_status:"failed",receipt_delivery_followup_actor:actor});
    expect(done.data!.receipt_delivery_followup_at).toBeTruthy();
    const refreshed=await reviewer.rpc("admin_withdrawal_delivery_queue",queueArgs);
    expect(refreshed.error).toBeNull();expect(refreshed.data.some((r:{id:string})=>r.id===declaration.id)).toBe(false);
  },90000);
});
