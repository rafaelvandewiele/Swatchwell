// Run ONLY in a new in-memory PGlite database. No network or Supabase secrets.
// Install the pinned test runtime in a temporary directory, not this repo.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const runtime=process.env.SWATCHWELL_WEAR_TEST_RUNTIME;
if(!runtime)throw new Error("Set SWATCHWELL_WEAR_TEST_RUNTIME to a temporary directory with @electric-sql/pglite@0.3.16");
const {PGlite}=createRequire(resolve(runtime,"package.json"))("@electric-sql/pglite");
const db=new PGlite();
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const migrations=[
 "20261104000100_user_profiles_and_admin.sql",
 "20261119000100_premium_weekly_outfit_plans.sql",
 "20261120000200_premium_wardrobe_insights.sql",
 "20261120000300_premium_outfit_rotation.sql"
];
try{
 await db.exec(`
 create role anon;
 create role authenticated;
 create role service_role bypassrls;
 create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
 $$;
 grant usage on schema public,auth to anon,authenticated,service_role;
 grant execute on function auth.uid() to anon,authenticated,service_role;
 alter default privileges in schema public grant all on tables to service_role;
 `);
 for(const path of migrations)await db.exec(read("supabase/migrations/"+path));
 const id="8ba153e0-9c70-4ff0-8ff1-f3c799d4ff01";
 await db.exec(`
 insert into auth.users(id,email,email_confirmed_at) values('${id}','pre-migration@example.invalid',now());
 update public.profiles set premium_source='admin' where id='${id}';
 insert into public.user_garment_wear_events(user_id,item_id,worn_on) values('${id}','old-item','2026-01-05');
 insert into public.user_outfit_wear_events(user_id,item_ids,outfit_name,worn_on) values('${id}',array['old-item'],'Historical outfit','2026-01-05');
 insert into public.user_weekly_plans(user_id,week_start,days)
 select '${id}','2026-01-05',jsonb_agg(jsonb_build_object('date',to_char(date '2026-01-05'+n,'YYYY-MM-DD'),'item_ids',jsonb_build_array('old-item'),'worn_at',case when n=0 then '2026-01-05T12:00:00Z' else null end) order by n) from generate_series(0,6)n;
 `);
 const snapshot=async(sql)=> (await db.query(sql)).rows;
 const before=await snapshot(`select (select jsonb_agg(to_jsonb(g)) from public.user_garment_wear_events g where user_id='${id}') as garments,(select jsonb_agg(to_jsonb(o)) from public.user_outfit_wear_events o where user_id='${id}') as outfits,(select jsonb_agg(to_jsonb(p)) from public.user_weekly_plans p where user_id='${id}') as plans`);
 const review=read("supabase/review/atomic-wear-history.sql");
 const delimiter="$".repeat(2),lines=review.split("\n");
 assert.ok(!lines.some(line=>line.endsWith(" as $")||line==="$;"),"unbalanced SQL body delimiter");
 assert.equal(lines.filter(line=>line.endsWith(" as "+delimiter)).length,lines.filter(line=>line===delimiter+";").length);
 await db.exec(review);
 const after=await snapshot(`select (select jsonb_agg(to_jsonb(g)-'legacy_unknown'-'manual_support') from public.user_garment_wear_events g where user_id='${id}') as garments,(select jsonb_agg(to_jsonb(o)-'legacy_unknown') from public.user_outfit_wear_events o where user_id='${id}') as outfits,(select jsonb_agg(to_jsonb(p)-'plan_revision') from public.user_weekly_plans p where user_id='${id}') as plans`);
 assert.deepEqual(after,before);
 const flags=await snapshot(`select (select bool_and(legacy_unknown and not manual_support) from public.user_garment_wear_events) as garments_preserved,(select bool_and(legacy_unknown) from public.user_outfit_wear_events) as outfits_preserved,(select count(*)=0 from public.outfit_wear_contributions) as no_inferred_links,(select count(*)=0 from public.weekly_plan_wear_links) as no_inferred_plan_links`);
 assert.deepEqual(flags,[{garments_preserved:true,outfits_preserved:true,no_inferred_links:true,no_inferred_plan_links:true}]);
 console.log("PASS pre-migration history preserved exactly, no inferred links");
 await db.exec(read("supabase/review/atomic-wear-history.test.sql"));
 console.log("PASS atomic wear transaction / provenance / stale revision / reset SQL suite");
 await db.exec(read("supabase/review/weekly-wear-history.test.sql"));
 console.log("PASS weekly planner transaction / guarded direct writes / pages / entitlement / cascade SQL suite");
 const remaining=await snapshot("select count(*)::int as users from auth.users");
 assert.deepEqual(remaining,[{users:1}]);
 console.log("PASS synthetic transaction fixtures rolled back");
}catch(error){
 console.error("Isolated SQL failure:",error?.message??String(error),"code",error?.code,"position",error?.position,"where",error?.where);
 process.exitCode=1;
}finally{await db.close();}
