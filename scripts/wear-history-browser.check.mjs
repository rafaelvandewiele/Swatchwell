// Real browser test of the built app, against a disposable local Supabase only.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
if(process.env.SWATCHWELL_NATIVE_WEAR_TEST!=="1"||process.env.SWATCHWELL_BROWSER_WEAR_TEST!=="1")throw Error("Local opt-in required");
const require=createRequire(resolve(process.env.SWATCHWELL_WEAR_TEST_RUNTIME,"package.json"));
const {createClient}=require("@supabase/supabase-js"),{chromium}=require("playwright");
const api=new URL(process.env.SWATCHWELL_LOCAL_URL??"");
assert.ok(api.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(api.hostname),"Only local Supabase allowed");
const url="http://127.0.0.1:4173";
const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY;
assert.ok(anon&&service&&anon!==service,"Missing fixture credentials");
const admin=createClient(api.origin,service,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const users=[];let browser,server,context;
function check(result,label){if(result.error)throw Error(label+": "+(result.error.code??"request_failed"));return result.data;}
const garment=(id,name,category,color)=>({id,name,category,color,createdAt:"2026-01-05T00:00:00Z"});
const wardrobe=[garment("fixture-shirt","Fixture white shirt","Shirts","#FFFFFF"),garment("fixture-knit","Fixture navy sweater","Sweaters","#243247"),garment("fixture-pants","Fixture grey trousers","Trousers","#777777"),garment("fixture-shoes","Fixture brown shoes","Shoes","#583C2C")];
async function account(pieces){
 const email="wear-browser-"+randomUUID()+"@example.com",password="Local-only-"+randomUUID()+"!";
 const data=check(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{preferred_language:"en"}}),"create local browser fixture");
 const user={id:data.user.id,email,password};users.push(user);
 check(await admin.from("profiles").update({premium_source:"subscription",language:"en"}).eq("id",user.id).select("id").single(),"grant synthetic Premium");
 check(await admin.from("user_style_data").upsert({user_id:user.id,wardrobe:pieces,saved_outfits:[]}),"seed synthetic wardrobe");
 return user;
}
const date=new Date(),monday=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()));
monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
const wornOn=monday.toISOString().slice(0,10);
const previous=new Date(monday);previous.setUTCDate(previous.getUTCDate()-1);
const previousDay=previous.toISOString().slice(0,10);
async function rows(table,user,select="*"){
 return check(await admin.from(table).select(select).eq("user_id",user.id),"verify "+table);
}
async function until(label,fn,timeout=20000){
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline){if(await fn())return;await delay(150);}
 throw Error("Timed out: "+label);
}
async function startWeb(){
 const env={PATH:process.env.PATH,HOME:process.env.HOME,CI:"true",NODE_ENV:"production",VITE_SUPABASE_URL:api.origin,VITE_SUPABASE_PUBLISHABLE_KEY:anon};
 const vite=resolve(createRequire(resolve("apps/web/package.json")).resolve("vite/package.json"),"../bin/vite.js");
 server=spawn(process.execPath,[vite,"preview","--host","127.0.0.1","--port","4173","--strictPort"],{cwd:resolve("apps/web"),env,stdio:"ignore"});
 let spawnError=null;server.on("error",error=>{spawnError=error;});
 await until("local web preview",async()=>{
  if(spawnError||server.exitCode!==null)throw Error("Web preview process exited");
  try{return (await fetch(url+"/",{signal:AbortSignal.timeout(1000)})).ok;}catch{return false;}
 });
}
async function newContext(){
 const c=await browser.newContext({locale:"en-GB",timezoneId:"UTC",viewport:{width:1440,height:1000}});
 await c.route("**/*",route=>{
  const u=new URL(route.request().url());
  return [url,api.origin].includes(u.origin)||["data:","blob:"].includes(u.protocol)?route.continue():route.abort();
 });
 await c.addInitScript(()=>localStorage.setItem("swatchwell-language-preference","en"));
 return c;
}
async function login(page,user,next){
 await page.goto(url+"/login?next="+encodeURIComponent(next),{waitUntil:"domcontentloaded"});
 await page.getByLabel("Email address",{exact:true}).fill(user.email);
 await page.getByLabel("Password",{exact:true}).fill(user.password);
 await page.locator("form").getByRole("button",{name:"Sign in",exact:true}).click();
 await page.waitForURL(u=>u.pathname===next,{timeout:20000});
}
const button=(root,name)=>root.getByRole("button",{name,exact:true});
async function open(page,path){await page.goto(url+path,{waitUntil:"domcontentloaded"});}
async function count(table,user,n){await until(table+" expected count "+n,async()=>(await rows(table,user,"id")).length===n);}
async function textVisible(page,text){await page.getByText(text,{exact:true}).first().waitFor({state:"visible",timeout:20000});}
try{
 const owner=await account(wardrobe),other=await account([garment("foreign-shirt","Other account shirt","Shirts","#FFFFFF")]);
 await startWeb();
 browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 context=await newContext();
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(20000);
 page.on("pageerror",error=>errors.push(error.name));
 page.on("dialog",dialog=>void dialog.accept());
 await login(page,owner,"/wardrobe-insights");
 const log=page.locator(".insights-log-grid article").filter({hasText:"Fixture white shirt"});
 await log.waitFor({state:"visible"});
 await page.locator(".insights-date-picker input").fill(wornOn);
 await button(log,"Log as worn").click();
 await textVisible(page,"Wear date saved.");
 await count("user_garment_wear_events",owner,1);
 const manual=(await rows("user_garment_wear_events",owner,"id,item_id,worn_on,manual_support"))[0];
 assert.equal(manual.item_id,"fixture-shirt");assert.equal(manual.worn_on,wornOn);assert.equal(manual.manual_support,true);
 console.log("PASS browser manual garment registration");
 await open(page,"/weekly-planner");
 const first=page.locator(".weekly-planner-day").first();
 await first.waitFor({state:"visible"});
 const picker=first.getByRole("combobox",{name:"Choose an outfit for this day"});
 await until("available outfit picker",async()=>await picker.isEnabled());
 await picker.click();
 const choices=page.getByRole("listbox").getByRole("option");
 await choices.nth(1).waitFor({state:"visible"});
 await choices.nth(1).click();
 await until("persisted weekly plan",async()=>(await rows("user_weekly_plans",owner,"days")).some(x=>x.days[0]?.item_ids?.length===4));
 await button(first,"Mark as worn").click();
 await button(first,"Undo worn").waitFor({state:"visible"});
 await count("user_outfit_wear_events",owner,1);await count("user_garment_wear_events",owner,4);
 assert.equal(await picker.isDisabled(),true,"Cannot replace a worn day");
 assert.equal(await button(first,"Clear day").isDisabled(),true,"Cannot clear a worn day");
 assert.equal((await rows("user_outfit_wear_events",owner,"worn_on"))[0].worn_on,wornOn);
 console.log("PASS browser planner mark, persisted day and disabled worn-day controls");
 await open(page,"/outfit-history");
 const entry=page.locator(".outfit-history-list article").filter({hasText:"Fixture white shirt"});
 await entry.waitFor({state:"visible"});
 await button(entry,"Delete").click();
 await page.getByRole("alert").filter({hasText:"This wear record belongs to your Weekly Planner."}).waitFor({state:"visible"});
 await count("user_outfit_wear_events",owner,1);
 await open(page,"/weekly-planner");
 await button(first,"Undo worn").click();
 await button(first,"Mark as worn").waitFor({state:"visible"});
 await count("user_outfit_wear_events",owner,0);
 await count("user_garment_wear_events",owner,1);
 assert.equal((await rows("user_garment_wear_events",owner,"id"))[0].id,manual.id);
 assert.equal((await rows("user_weekly_plans",owner,"days"))[0].days[0].worn_at,null);
 console.log("PASS browser linked-record protection and undo preserves original manual wear");
 await open(page,"/outfits");
 const mark=page.locator(".outfit-mark-worn-button").first();
 await mark.waitFor({state:"visible"});await mark.click();
 await count("user_outfit_wear_events",owner,1);
 await open(page,"/outfit-history");
 const regular=page.locator(".outfit-history-list article").first();
 await regular.waitFor({state:"visible"});
 await regular.locator('input[type="date"]').fill(previousDay);
 await until("outfit date moved",async()=>(await rows("user_outfit_wear_events",owner,"worn_on"))[0]?.worn_on===previousDay);
 await button(regular,"Delete").click();
 await count("user_outfit_wear_events",owner,0);
 await count("user_garment_wear_events",owner,1);
 assert.equal((await rows("user_garment_wear_events",owner,"id"))[0].id,manual.id);
 console.log("PASS browser outfit generator mark, date change and exact deletion");
 await open(page,"/wardrobe-insights");
 const event=page.locator(".insights-event-list article").filter({hasText:"Fixture white shirt"});
 await event.waitFor({state:"visible"});await button(event,"Remove").click();
 await count("user_garment_wear_events",owner,0);
 await log.waitFor({state:"visible"});await button(log,"Log as worn").click();
 await count("user_garment_wear_events",owner,1);
 await button(page,"Reset all wear data").click();
 await count("user_garment_wear_events",owner,0);
 console.log("PASS browser individual garment removal and confirmed reset");
 await open(page,"/account");
 await button(page,"Sign out").click();
 await page.locator('input[type="email"]').waitFor({state:"visible"});
 await login(page,other,"/wardrobe-insights");
 await page.locator(".insights-log-grid").getByText("Other account shirt",{exact:true}).waitFor({state:"visible"});
 assert.equal(await page.getByText("Fixture white shirt",{exact:true}).count(),0);
 await count("user_garment_wear_events",other,0);
 assert.deepEqual(errors,[],"Uncaught browser errors");
 console.log("PASS browser account switch and isolation");
}catch(error){
 console.error("Browser wear integration failed:",error?.message?.split("\n")[0]??"unknown_error");process.exitCode=1;
}finally{
 if(context)await context.close().catch(()=>{});
 if(browser)await browser.close().catch(()=>{});
 if(server&&server.exitCode===null)server.kill("SIGTERM");
 for(const u of users)await admin.auth.admin.deleteUser(u.id).catch(()=>{});
}
