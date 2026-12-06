// Real deployment order rehearsal, never run against hosted Supabase.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {copyFileSync,readdirSync,existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
if(process.env.SWATCHWELL_NATIVE_WEAR_TEST!=="1"||process.env.SWATCHWELL_CUTOVER_REHEARSAL!=="1")throw Error("Local opt-in required");
function local(raw,protocols){const u=new URL(raw??"");assert.ok(protocols.includes(u.protocol)&&["127.0.0.1","localhost","[::1]"].includes(u.hostname),"Only local URLs");return raw;}
const url=local(process.env.SWATCHWELL_LOCAL_URL,["http:"]);
const dbUrl=local(process.env.SWATCHWELL_LOCAL_DB_URL,["postgres:","postgresql:"]);
const require=createRequire(resolve(process.env.SWATCHWELL_WEAR_TEST_RUNTIME,"package.json"));
const {createClient}=require("@supabase/supabase-js"),{Client}=require("pg");
const root=resolve(process.env.SWATCHWELL_LOCAL_STACK_ROOT??"");
assert.ok(root.startsWith(resolve(process.env.RUNNER_TEMP)+"/swatchwell-wear-native.")&&existsSync(resolve(root,"supabase/config.toml")),"Disposable project required");
const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY;
assert.ok(anon&&service&&anon!==service,"Missing fixture credentials");
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts),client=createClient(url,anon,opts);
const db=new Client({connectionString:dbUrl,connectionTimeoutMillis:5000,statement_timeout:15000});
let userId,token;
const day="2026-01-05";
function check(r,label){if(r.error)throw Error(label+": "+(r.error.code??"request_failed"));return r.data;}
async function request(action){
 const r=await fetch(url+"/functions/v1/wear-history-mutate",{method:"POST",headers:{apikey:anon,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({expectedUserId:userId,...action}),signal:AbortSignal.timeout(20000),redirect:"error"});
 return {status:r.status,data:await r.json().catch(()=>null)};
}
async function revision(){const r=await request({action:"revision"});assert.equal(r.status,200);return r.data.revision;}
async function snapshot(){
 const r=await db.query("select (select jsonb_agg(to_jsonb(g)-'legacy_unknown'-'manual_support' order by g.id) from public.user_garment_wear_events g where user_id=$1) garments,(select jsonb_agg(to_jsonb(o)-'legacy_unknown' order by o.id) from public.user_outfit_wear_events o where user_id=$1) outfits,(select jsonb_agg(to_jsonb(p)-'plan_revision' order by p.id) from public.user_weekly_plans p where user_id=$1) plans",[userId]);
 return r.rows[0];
}
function cli(args){execFileSync("supabase",args,{cwd:root,env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:"true"},stdio:"ignore",timeout:60000});}
try{
 await db.connect();
 const email="wear-cutover-"+randomUUID()+"@example.com",password="Local-only-"+randomUUID()+"!";
 userId=check(await admin.auth.admin.createUser({email,password,email_confirm:true}),"create synthetic account").user.id;
 token=check(await client.auth.signInWithPassword({email,password}),"login synthetic account").session.access_token;
 check(await admin.from("profiles").update({premium_source:"subscription"}).eq("id",userId),"seed Premium");
 const before=await request({action:"revision"});
 assert.equal(before.status,503);assert.equal(before.data?.error,"unavailable");
 const early=await request({action:"manual_add",expectedRevision:0,itemIds:["early"],wornOn:day});
 assert.equal(early.status,503);assert.equal(early.data?.error,"unavailable");
 // Old app remains usable during staging: it still has only its original
 // scoped RLS rights until the atomic migration is committed.
 check(await client.from("user_garment_wear_events").insert({user_id:userId,item_id:"historical",worn_on:day}),"legacy garment writer");
 check(await client.from("user_outfit_wear_events").insert({user_id:userId,item_ids:["historical"],outfit_name:"Historical fixture",worn_on:day}),"legacy outfit writer");
 const days=Array.from({length:7},(_,i)=>({date:"2026-01-"+String(i+5).padStart(2,"0"),item_ids:["historical"],worn_at:i===0?"2026-01-05T12:00:00Z":null,occasion:"Everyday",weather:"Any weather",pinned:false}));
 check(await client.from("user_weekly_plans").insert({user_id:userId,week_start:day,days}),"legacy plan writer");
 const old=await snapshot();assert.equal(old.garments.length,1);assert.equal(old.outfits.length,1);assert.equal(old.plans.length,1);
 console.log("PASS staged Edge rejects new operations; legacy account writes remain available");
 // Generate the migration with CLI and apply to the disposable local stack.
 cli(["migration","new","wear_history_review","--help"]);
 cli(["migration","up","--help"]);
 cli(["migration","new","wear_history_review"]);
 const dir=resolve(root,"supabase/migrations"),files=readdirSync(dir).filter(x=>x.endsWith("_wear_history_review.sql"));
 assert.equal(files.length,1);
 copyFileSync(resolve(process.env.GITHUB_WORKSPACE,"supabase/review/atomic-wear-history.sql"),resolve(dir,files[0]));
 cli(["migration","up","--local"]);
 await db.query("notify pgrst, 'reload schema'");
 let ready=false;
 for(let i=0;i<30;i++){const r=await request({action:"revision"});if(r.status===200&&r.data?.revision===0){ready=true;break;}await delay(200);}
 assert.ok(ready,"New RPCs not available after migration");
 assert.deepEqual(await snapshot(),old,"Existing history changed during cutover");
 const flags=(await db.query("select (select bool_and(legacy_unknown and not manual_support) from public.user_garment_wear_events where user_id=$1) garments,(select bool_and(legacy_unknown) from public.user_outfit_wear_events where user_id=$1) outfits,(select count(*)=0 from public.outfit_wear_contributions where user_id=$1) no_links",[userId])).rows[0];
 assert.deepEqual(flags,{garments:true,outfits:true,no_links:true});
 assert.ok((await client.from("user_garment_wear_events").insert({user_id:userId,item_id:"legacy-after",worn_on:day})).error);
 assert.ok((await client.from("user_outfit_wear_events").delete().eq("user_id",userId)).error);
 assert.equal(await revision(),0);
 assert.ok((await client.from("wear_history_release_control").update({writes_enabled:false}).eq("singleton",true)).error);
 assert.ok((await client.rpc("require_wear_history_writes_enabled")).error);
 console.log("PASS atomic migration enables API, preserves all old rows and revokes direct writes");
 // The switch is enforced in both mutation RPCs, not only in the Edge layer.
 await db.query("update public.wear_history_release_control set writes_enabled=false where singleton");
 assert.equal(await revision(),0);
 const paused=await request({action:"manual_add",expectedRevision:0,itemIds:["paused"],wornOn:day});
 assert.equal(paused.status,503);assert.equal(paused.data?.error,"unavailable");
 const plan=old.plans[0];
 const undo=await request({action:"planner_undo",expectedRevision:0,planId:plan.id,planRevision:0,wornOn:day});
 assert.equal(undo.status,503);assert.equal(undo.data?.error,"unavailable");
 assert.deepEqual(await snapshot(),old);
 assert.equal(await revision(),0);
 console.log("PASS database write pause blocks both APIs without deleting history or disabling reads");
 await db.query("update public.wear_history_release_control set writes_enabled=true where singleton");
 const applied=await request({action:"manual_add",expectedRevision:0,itemIds:["after"],wornOn:day});
 assert.equal(applied.status,200);assert.equal(applied.data?.revision,1);
 assert.ok((await client.from("user_garment_wear_events").insert({user_id:userId,item_id:"legacy-restored",worn_on:day})).error);
 console.log("PASS forward recovery resumes only guarded writes");
}catch(error){console.error("Cutover rehearsal failed:",error?.message?.split("\n")[0]??"unknown_error");process.exitCode=1;}
finally{
 // Restore only the local test switch, never direct client grants.
 await db.query("update public.wear_history_release_control set writes_enabled=true where singleton").catch(()=>{});
 if(userId)await admin.auth.admin.deleteUser(userId).catch(()=>{});
 await db.end().catch(()=>{});
}
