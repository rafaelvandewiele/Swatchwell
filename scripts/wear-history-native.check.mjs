// Real local Supabase integration: no hosted URL, no real users or payment secrets.
// Requires the disposable stack and pinned temporary SDK + pg runtime.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
if(process.env.SWATCHWELL_NATIVE_WEAR_TEST!=="1")throw Error("Explicit local test opt-in required");
function localUrl(raw,protocols){
 const u=new URL(raw??"");
 assert.ok(protocols.includes(u.protocol)&&["localhost","127.0.0.1","[::1]"].includes(u.hostname),"Only local disposable endpoints permitted");
 return raw;
}
const url=localUrl(process.env.SWATCHWELL_LOCAL_URL,["http:"]);
const dbUrl=localUrl(process.env.SWATCHWELL_LOCAL_DB_URL,["postgres:","postgresql:"]);
const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY;
assert.ok(anon&&service&&anon!==service,"Missing local credentials");
const require=createRequire(resolve(process.env.SWATCHWELL_WEAR_TEST_RUNTIME,"package.json"));
const {createClient}=require("@supabase/supabase-js"),{Client}=require("pg");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,options),users=[],channels=[],connections=[];
const day="2026-01-05";
function check(result,label){if(result.error)throw Error(label+": "+(result.error.code??result.error.message));return result.data;}
async function account(premium){
 const email="wear-local-"+randomUUID()+"@example.com",password="Local-only-"+randomUUID()+"!";
 const created=check(await admin.auth.admin.createUser({email,password,email_confirm:true}),"create synthetic account");
 const client=createClient(url,anon,options);
 const fixture={id:created.user.id,client,token:null};users.push(fixture);
 const data=check(await client.auth.signInWithPassword({email,password}),"local sign in");
 assert.equal(data.user.id,fixture.id);fixture.token=data.session.access_token;
 if(premium)check(await admin.from("profiles").update({premium_source:"subscription"}).eq("id",fixture.id).select("id").single(),"synthetic premium");
 return fixture;
}
async function edge(fixture,body,{origin,token}={}){
 const headers={apikey:anon,"content-type":"application/json"};
 if(fixture||token)headers.Authorization="Bearer "+(token??fixture.token);
 if(origin)headers.Origin=origin;
 const res=await fetch(url+"/functions/v1/wear-history-mutate",{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:"error"});
 const data=await res.json().catch(()=>null);
 return {status:res.status,data};
}
function ok(result,label,status=200){assert.equal(result.status,status,label+" (HTTP "+result.status+", "+String(result.data?.error??result.data?.status??"unknown")+")");return result.data;}
const page=(user,kind="garment")=>({action:"page",expectedUserId:user.id,kind,expectedRevision:null,afterId:null});
async function revision(user){return ok(await edge(user,{action:"revision",expectedUserId:user.id}),"read revision").revision;}
async function connect(){
 const client=new Client({connectionString:dbUrl,connectionTimeoutMillis:5000,statement_timeout:15000});
 await client.connect();connections.push(client);return client;
}
async function nativeRace(owner){
 const first=await connect(),second=await connect(),observer=await connect();
 const pid=(await second.query("select pg_backend_pid() as id")).rows[0].id;
 const mutation="select public.mutate_wear_history($1,$1,0,'manual_add',null,array[$2]::text[],null,$3::date) as result";
 await first.query("begin");await first.query("set local role service_role");
 const one=(await first.query(mutation,[owner.id,"shared",day])).rows[0].result;
 assert.equal(one.status,"applied");assert.equal(one.revision,1);
 await second.query("set role service_role");
 let settled=false;
 // Attach both handlers immediately so a rejected query cannot be unhandled.
 const pending=second.query(mutation,[owner.id,"race-loser",day]).then(result=>({result}),error=>({error})).finally(()=>{settled=true;});
 try{
  let blocked=false;
  for(let i=0;i<50;i++){
   const activity=(await observer.query("select wait_event_type from pg_stat_activity where pid=$1",[pid])).rows[0];
   if(activity?.wait_event_type==="Lock"){blocked=true;break;}
   if(settled)break;
   await delay(50);
  }
  assert.equal(blocked,true,"Second native transaction must actually wait on the first");
  await first.query("commit");
  const two=await pending;if(two.error)throw two.error;
  assert.deepEqual(two.result.rows[0].result,{status:"conflict",revision:1});
  assert.equal(await revision(owner),1);
  const items=ok(await edge(owner,page(owner)),"race result page").rows.map(x=>x.item_id);
  assert.deepEqual(items,["shared"]);
  console.log("PASS concurrent native connections: row lock observed, stale writer rejected");
 }finally{await first.query("rollback").catch(()=>{});await pending;}
}
async function subscribe(user,table,filter,onEvent,label){
 await user.client.realtime.setAuth(user.token);
 let joined=false,postgresReady=false,finished=false,timer;
 let resolveReady;
 const ready=new Promise(resolve=>{resolveReady=resolve;});
 const settle=result=>{if(finished)return;finished=true;clearTimeout(timer);resolveReady(result);};
 const maybeReady=()=>{if(joined&&postgresReady)settle(true);};
 // phx_join acknowledgment (SUBSCRIBED) is not sufficient. The separate
 // postgres_changes system event confirms the replication subscription.
 // Observe both events without exposing message contents or auth tokens.
 const channel=user.client.channel("wear-test-"+randomUUID())
  .on("system",{},payload=>{
   if(payload?.extension!=="postgres_changes")return;
   if(payload.status==="ok"){
    postgresReady=true;maybeReady();
   }else if(payload.status==="error"){
    console.log("Realtime PostgreSQL subscription error:",label);
   }
  })
  .on("postgres_changes",{event:"INSERT",schema:"public",table,filter},onEvent);
 channels.push({client:user.client,channel});
 timer=setTimeout(()=>settle(false),15000);
 channel.subscribe(status=>{
  if(status==="SUBSCRIBED"){joined=true;maybeReady();}
  else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED")settle(false);
 });
 const confirmed=await ready;
 console.log("Realtime readiness:",JSON.stringify({label,joined,postgresReady,confirmed}));
 return confirmed;
}

try{
 const owner=await account(true),other=await account(true),free=await account(false);
 assert.equal(await revision(owner),0);
 assert.equal(ok(await edge(owner,page(owner)),"empty owner page").rows.length,0);
 assert.equal((await edge(null,page(owner))).status,401);
 assert.equal((await edge(owner,page(other))).status,403);
 assert.equal((await edge(free,page(free))).status,403);
 assert.equal((await edge(owner,page(owner),{origin:"https://untrusted.example.invalid"})).status,403);
 assert.equal((await edge(owner,{...page(owner),unexpected:"field"})).status,400);
 assert.ok((await owner.client.rpc("wear_history_revision",{p_actor_id:owner.id,p_expected_user_id:owner.id})).error);
 assert.ok((await owner.client.from("user_garment_wear_events").insert({user_id:owner.id,item_id:"direct",worn_on:day})).error);
 console.log("PASS real Auth, CORS, owner binding, Premium and direct-write restrictions");
 await nativeRace(owner);
 const diagnostic=await connect();
 const publication=(await diagnostic.query("select tablename from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('user_weekly_plans','user_outfit_wear_events','user_garment_wear_events') order by tablename")).rows.map(x=>x.tablename);
 const wal=(await diagnostic.query("show wal_level")).rows[0].wal_level;
 console.log("Local Realtime publication:",JSON.stringify(publication),"WAL:",wal);
 // Do not change the local publication here: its configuration is part of the test.
 const dates=Array.from({length:7},(_,i)=>({date:"2026-01-"+String(i+5).padStart(2,"0"),item_ids:["shared","planner-only"],worn_at:null,occasion:"Everyday",weather:"Any weather",pinned:false}));
 const plan=check(await owner.client.from("user_weekly_plans").insert({user_id:owner.id,week_start:day,days:dates}).select("id,plan_revision,days").single(),"save real plan");
 assert.equal(plan.plan_revision,0);
 const entryId=randomUUID();
 const mark={action:"planner_mark",expectedUserId:owner.id,expectedRevision:1,planId:plan.id,planRevision:0,wornOn:day,entryId,itemIds:dates[0].item_ids,name:"Local fixture"};
 let ownerEvents=0,foreignEvents=0,allOwnerEvents=0,allForeignEvents=0;
 const readiness=await Promise.all([
  subscribe(owner,"user_outfit_wear_events","user_id=eq."+owner.id,payload=>{allOwnerEvents++;if(payload.new?.id===entryId)ownerEvents++;},"owner"),
  subscribe(other,"user_outfit_wear_events","user_id=eq."+owner.id,payload=>{allForeignEvents++;if(payload.new?.id===entryId)foreignEvents++;},"foreign")
 ]);
 // Even a readiness timeout must not conceal independent endpoint checks.
 const marked=ok(await edge(owner,mark),"atomic mark");
 assert.equal(marked.entryId,entryId);assert.equal(marked.revision,2);
 for(let i=0;i<100&&ownerEvents===0;i++)await delay(100);
 await delay(400);
 const realtimeOk=readiness.every(Boolean)&&ownerEvents>=1&&foreignEvents===0;
 if(!realtimeOk){
  const slots=(await diagnostic.query("select slot_type,plugin,active from pg_replication_slots order by slot_type,plugin")).rows;
  console.log("Realtime diagnostic:",JSON.stringify({readiness,ownerEvents,foreignEvents,allOwnerEvents,allForeignEvents,publication,wal,slots}));
 }
 // Continue independent database and endpoint assertions even if the notification
 // is missing. Report the Realtime failure after those checks have run.
 const readPlan=async()=>check(await owner.client.from("user_weekly_plans").select("id,plan_revision,days").eq("id",plan.id).single(),"read real plan");
 const worn=await readPlan();assert.equal(worn.plan_revision,1);assert.ok(worn.days[0].worn_at);
 const ownerDirect=check(await owner.client.from("user_outfit_wear_events").select("id").eq("id",entryId).maybeSingle(),"owner direct RLS read");
 assert.equal(ownerDirect?.id,entryId);
 const foreignDirect=check(await other.client.from("user_outfit_wear_events").select("id").eq("id",entryId).maybeSingle(),"foreign direct RLS read");
 assert.equal(foreignDirect,null);
 const owned=ok(await edge(owner,page(owner)),"owner garment page");
 assert.deepEqual(owned.rows.map(x=>x.item_id).sort(),["planner-only","shared"]);
 assert.deepEqual(ok(await edge(other,page(other)),"other garment page").rows,[]);
 assert.equal((await edge(owner,mark)).status,409);
 assert.equal(ok(await edge(owner,{action:"outfit_remove",expectedUserId:owner.id,expectedRevision:2,entryId}),"linked outfit conflict",409).status,"planner_linked");
 assert.equal((await edge(other,{action:"planner_undo",expectedUserId:other.id,expectedRevision:0,planId:plan.id,planRevision:1,wornOn:day})).status,404);
 const changed=worn.days.map((row,i)=>i===0?{...row,worn_at:null}:row);
 assert.ok((await owner.client.from("user_weekly_plans").update({days:changed}).eq("id",plan.id)).error);
 const edited=worn.days.map((row,i)=>i===0?{...row,occasion:"Formal"}:row);
 const saved=check(await owner.client.from("user_weekly_plans").update({days:edited}).eq("id",plan.id).eq("plan_revision",1).select("id,plan_revision").single(),"ordinary CAS plan save");
 assert.equal(saved.plan_revision,2);
 const stale=check(await owner.client.from("user_weekly_plans").update({days:edited}).eq("id",plan.id).eq("plan_revision",1).select("id"),"stale CAS response");
 assert.deepEqual(stale,[]);
 const undone=ok(await edge(owner,{action:"planner_undo",expectedUserId:owner.id,expectedRevision:2,planId:plan.id,planRevision:2,wornOn:day}),"atomic undo");
 assert.equal(undone.revision,3);assert.equal((await readPlan()).days[0].worn_at,null);
 assert.deepEqual(ok(await edge(owner,page(owner)),"undo preserves manual garment").rows.map(x=>x.item_id),["shared"]);
 assert.deepEqual(ok(await edge(owner,page(owner,"outfit")),"undo removes only linked outfit").rows,[]);
 console.log("PASS real Edge, PostgREST, planner mark/undo, conflict and RLS");
 check(await admin.from("profiles").update({premium_source:"none"}).eq("id",owner.id),"remove synthetic premium");
 assert.equal((await edge(owner,page(owner))).status,403);
 assert.equal((await edge(owner,{action:"garment_reset",expectedUserId:owner.id,expectedRevision:3})).status,403);
 assert.deepEqual(check(await owner.client.from("user_garment_wear_events").select("id"),"downgraded read"),[]);
 check(await admin.auth.admin.deleteUser(owner.id),"delete synthetic account");
 for(const table of ["wear_history_versions","user_weekly_plans","user_garment_wear_events","user_outfit_wear_events","outfit_wear_contributions","weekly_plan_wear_links"]){
  const remains=check(await admin.from(table).select("user_id").eq("user_id",owner.id),"cascade "+table);
  assert.deepEqual(remains,[],"cascade "+table);
 }
 console.log("PASS entitlement loss and account-deletion cascade");
 assert.deepEqual(publication,["user_garment_wear_events","user_outfit_wear_events","user_weekly_plans"],"Missing wear-table publication");
 assert.equal(wal,"logical","Local database must support logical replication");
 assert.ok(realtimeOk,"Realtime failed: owner notification missing or foreign notification received");
 console.log("PASS owner Realtime change delivery and foreign-account isolation");
}catch(error){
 console.error("Native integration failed:",error?.message??String(error));
 process.exitCode=1;
}finally{
 for(const {client,channel} of channels)await client.removeChannel(channel).catch(()=>{});
 for(const c of connections)await c.end().catch(()=>{});
 for(const user of users){await admin.auth.admin.deleteUser(user.id).catch(()=>{});await user.client.removeAllChannels().catch(()=>{});}
}
