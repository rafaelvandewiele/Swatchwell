import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {createElement,act} from "react";
import {createRoot} from "react-dom/client";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import type {GarmentWearEvent} from "../apps/web/src/features/wardrobe-insights/insights";

const runtime=process.env.SWATCHWELL_WEAR_TEST_RUNTIME;
if(!runtime)throw new Error("Set SWATCHWELL_WEAR_TEST_RUNTIME to temporary jsdom@26.1.0 runtime");
const {JSDOM}=createRequire(resolve(runtime,"package.json"))("jsdom");
const fake=vi.hoisted(()=>({
 session:null as any,
 auth:new Set<(event:string,session:any)=>void>(),
 realtime:new Set<()=>void>(),
 calls:[] as {body:any;headers:any}[],
 invoke:vi.fn(),
}));
vi.mock("../apps/web/src/lib/supabase.ts",()=>({supabase:{
 auth:{
  getSession:async()=>({data:{session:fake.session},error:null}),
  onAuthStateChange:(fn:(event:string,session:any)=>void)=>{fake.auth.add(fn);return {data:{subscription:{unsubscribe:()=>fake.auth.delete(fn)}}};}
 },
 functions:{invoke:(_name:string,request:any)=>{fake.calls.push(request);return fake.invoke(request);}},
 channel:()=>{
  const callbacks=new Set<()=>void>();
  const channel={on:(_event:string,_filter:any,fn:()=>void)=>{callbacks.add(fn);fake.realtime.add(fn);return channel;},subscribe:(status?:(s:string)=>void)=>{status?.("SUBSCRIBED");return channel;},callbacks};
  return channel;
 },
 removeChannel:async(channel:any)=>{for(const fn of channel.callbacks)fake.realtime.delete(fn);}
}}));
import {useWearHistory} from "../apps/web/src/features/outfit-history/useWearHistory";

const A="8ba153e0-9c70-4ff0-8ff1-f3c799d4fa01",B="8ba153e0-9c70-4ff0-8ff1-f3c799d4fa02";
const row=(id:string,item_id:string)=>({id,item_id,worn_on:"2026-01-05"});
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const session=(account:string)=>({user:{id:account,email_confirmed_at:"2026-01-01"},access_token:"token-"+account});
let revision:number,rows:GarmentWearEvent[],root:ReturnType<typeof createRoot>,dom:any,container:HTMLDivElement;
let latest:ReturnType<typeof useWearHistory<GarmentWearEvent>>;
function Probe({account,enabled=true}:{account:string;enabled?:boolean}){
 latest=useWearHistory<GarmentWearEvent>(account,enabled,"garment");
 return createElement("div",null,latest.ready?"ready":"blocked",":",latest.rows.map(r=>r.item_id).join(","),":",latest.problem??"");
}
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>resolve=done);return {promise,resolve};}
const tick=()=>new Promise(resolve=>setTimeout(resolve,5));
const waitRealtime=()=>new Promise(resolve=>setTimeout(resolve,130));
async function mount(account=A,enabled=true){await act(async()=>{root.render(createElement(Probe,{account,enabled}));await tick();});}
function emit(sessionValue:any){fake.session=sessionValue;for(const listener of [...fake.auth])listener("SIGNED_IN",sessionValue);}
function realtime(){for(const callback of [...fake.realtime])callback();}
const defaultReply=async({body}:any)=>{
 if(body.action==="page"){
  const dataRows=body.expectedUserId===A?rows:[row(id(900),"account-b-item")];
  const remaining=dataRows.filter(r=>body.afterId===null||r.id>body.afterId);
  return {data:{status:"ok",revision,rows:remaining.slice(0,250),nextAfterId:remaining.length>250?remaining[249].id:null},error:null};
 }
 if(body.action==="revision")return {data:{status:"ok",revision},error:null};
 revision++;
 return {data:{status:"applied",revision,entryId:body.entryId??null,legacyPreserved:false},error:null};
};
beforeEach(()=>{
 dom=new JSDOM('<div id="root"></div>',{url:"https://swatchwell.test"});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 container=document.getElementById("root") as HTMLDivElement;root=createRoot(container);
 fake.auth.clear();fake.realtime.clear();fake.calls.length=0;fake.session=session(A);
 revision=0;rows=[row(id(1),"account-a-item")];fake.invoke.mockReset().mockImplementation(defaultReply);
});
afterEach(async()=>{await act(async()=>{root.unmount();});dom.window.close();});
describe("actual React wear snapshot hook",()=>{
 it("reads once on mount and ignores every browser focus return",async()=>{
  await mount();
  expect(latest.ready).toBe(true);
  await act(async()=>{window.dispatchEvent(new dom.window.Event("focus"));await waitRealtime();});
  expect(fake.calls.filter(c=>c.body.action==="page")).toHaveLength(1);
  await act(async()=>{window.dispatchEvent(new dom.window.Event("blur"));window.dispatchEvent(new dom.window.Event("focus"));window.dispatchEvent(new dom.window.Event("online"));document.dispatchEvent(new dom.window.Event("visibilitychange"));await waitRealtime();});
  expect(fake.calls.filter(c=>c.body.action==="page")).toHaveLength(1);
  await act(async()=>{realtime();await waitRealtime();});
  expect(fake.calls.filter(c=>c.body.action==="page")).toHaveLength(2);
 });
 it("binds every request to the expected account token and blocks duplicate mutations",async()=>{
  await mount();
  expect(latest.ready).toBe(true);
  expect(fake.calls[0].body.expectedUserId).toBe(A);
  expect(fake.calls[0].headers.Authorization).toBe("Bearer token-"+A);
  const pending=deferred<any>();fake.invoke.mockImplementationOnce(()=>pending.promise);
  const handler=latest.mutate;let operation!:Promise<boolean>;
  await act(async()=>{operation=handler({action:"manual_add",itemIds:["new"],wornOn:"2026-01-05"});await tick();});
  expect(await handler({action:"garment_reset"})).toBe(false);
  await act(async()=>{revision=1;rows.push(row(id(2),"new"));pending.resolve({data:{status:"applied",revision:1,entryId:null,legacyPreserved:false},error:null});expect(await operation).toBe(true);});
  expect(fake.calls.filter(c=>c.body.action!=="page")).toHaveLength(1);
  expect(latest.rows.map(r=>r.item_id)).toContain("new");
  expect(await handler({action:"garment_reset"})).toBe(false);
 });
 it("discards a delayed A page after account B is loaded",async()=>{
  const pending=deferred<any>();fake.invoke.mockImplementationOnce(()=>pending.promise);
  await mount(A);expect(latest.ready).toBe(false);
  await act(async()=>{emit(session(B));root.render(createElement(Probe,{account:B}));await tick();});
  expect(container.textContent).toContain("account-b-item");
  await act(async()=>{pending.resolve({data:{status:"ok",revision:0,rows:[row(id(1),"secret-a")],nextAfterId:null},error:null});await tick();});
  expect(container.textContent).toContain("account-b-item");expect(container.textContent).not.toContain("secret-a");
  expect(fake.calls.filter(c=>c.body.expectedUserId===B).every(c=>c.headers.Authorization==="Bearer token-"+B)).toBe(true);
 });
 it("fails closed on a mixed page revision",async()=>{
  rows=Array.from({length:251},(_,i)=>row(id(i+1),"item-"+i));
  fake.invoke.mockImplementationOnce(defaultReply).mockImplementationOnce(async({body}:any)=>{
   expect(body.expectedRevision).toBe(0);expect(body.afterId).toBe(id(250));
   return {data:{status:"ok",revision:1,rows:[rows[250]],nextAfterId:null},error:null};
  });
  await mount();expect(latest.ready).toBe(false);expect(latest.rows).toHaveLength(0);
  expect(await latest.mutate({action:"garment_reset"})).toBe(false);
 });
 it("reloads after a conflict without replaying the original command",async()=>{
  await mount();
  fake.invoke.mockImplementationOnce(async()=>{revision=1;rows.push(row(id(2),"external"));return {data:null,error:{context:new Response(JSON.stringify({status:"conflict",revision:1}),{status:409})}};});
  await act(async()=>{expect(await latest.mutate({action:"garment_reset"})).toBe(false);});
  expect(fake.calls.filter(c=>c.body.action==="garment_reset")).toHaveLength(1);
  expect(latest.problem).toBe("changed");expect(latest.rows.map(r=>r.item_id)).toContain("external");
 });
 it("retains a realtime notification during the post-write refresh",async()=>{
  await mount();
  const postRead=deferred<any>();
  fake.invoke.mockImplementationOnce(async()=>{revision=1;return {data:{status:"applied",revision:1,entryId:null,legacyPreserved:false},error:null};})
   .mockImplementationOnce(()=>postRead.promise);
  let operation!:Promise<boolean>;
  await act(async()=>{operation=latest.mutate({action:"manual_add",itemIds:["new"],wornOn:"2026-01-05"});await tick();});
  const firstCount=fake.calls.length;
  await act(async()=>{realtime();revision=2;rows.push(row(id(2),"external"));postRead.resolve({data:{status:"ok",revision:1,rows:[row(id(1),"account-a-item")],nextAfterId:null},error:null});await operation;await waitRealtime();});
  expect(fake.calls.length).toBeGreaterThan(firstCount);expect(latest.rows.map(r=>r.item_id)).toContain("external");
 });
 it("invalidates old handlers immediately on sign out or Premium loss",async()=>{
  await mount();const handler=latest.mutate;
  await act(async()=>{emit(null);await tick();});
  expect(latest.ready).toBe(false);expect(await handler({action:"garment_reset"})).toBe(false);
  fake.session=session(A);await mount(A,false);
  expect(latest.ready).toBe(false);expect(fake.calls.filter(c=>c.body.action==="garment_reset")).toHaveLength(0);
 });
});
