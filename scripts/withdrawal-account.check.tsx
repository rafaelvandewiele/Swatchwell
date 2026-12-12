import {beforeAll,beforeEach,afterEach,afterAll,describe,it,expect,vi} from "vitest";
import {createElement,act} from "react";
import type {Root} from "react-dom/client";
import {createRequire} from "node:module";
import {resolve} from "node:path";

const runtime=process.env.SWATCHWELL_SESSION_TEST_RUNTIME;
if(!runtime)throw Error("Set SWATCHWELL_SESSION_TEST_RUNTIME to a temporary jsdom runtime");
const {JSDOM}=createRequire(resolve(runtime,"package.json"))("jsdom");
const fake=vi.hoisted(()=>({
  user:null as null|{id:string;email:string;email_confirmed_at:string},
  profileRead:vi.fn(),
  submit:vi.fn(),
}));
vi.mock("../apps/web/src/lib/i18n.tsx",()=>({useI18n:()=>({language:"en"})}));
vi.mock("../apps/web/src/lib/supabase.ts",()=>({
  isSupabaseConfigured:true,
  supabase:{auth:{
    getSession:async()=>({data:{session:fake.user?{user:fake.user,access_token:"token-"+fake.user.id}:null},error:null}),
    getUser:async(token?:string)=>({data:{user:fake.user&&token==="token-"+fake.user.id?fake.user:null},error:null}),
  }},
  accountDataClient:(token:string)=>({from:(table:string)=>{
    if(table!=="profiles")throw Error("Unexpected table");
    let id="";
    const builder={
      select:()=>builder,
      eq:(key:string,value:string)=>{if(key!=="id"||token!=="token-"+value)throw Error("Account binding mismatch");id=value;return builder;},
      maybeSingle:()=>fake.profileRead(id),
    };
    return builder;
  }}),
}));
vi.mock("../supabase/functions/_shared/withdrawal-transport.mjs",()=>({submitPublicWithdrawal:fake.submit,fetchWithdrawalAvailability:async()=>true}));

vi.mock("../apps/web/src/features/legal/WithdrawalChallenge",async()=>{
  const {useEffect}=await import("react");
  return {default:({onToken}:{onToken:(value:string)=>void})=>{useEffect(()=>onToken("test-challenge"),[onToken]);return null;}};
});
let Component:typeof import("../apps/web/src/features/legal/WithdrawalPage.tsx").default;
let dom:InstanceType<typeof JSDOM>,root:Root,container:HTMLDivElement;
const user=(id:string)=>({id,email:id+"@example.invalid",email_confirmed_at:"2026-01-01T00:00:00Z"});
const stamp="2026-12-07T18:00:00.000Z";
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done});return {promise,resolve};}
function button(label:string){
  const node=Array.from(container.querySelectorAll("button")).find(x=>x.textContent===label);
  if(!node)throw Error("Missing button "+label);
  return node;
}
async function click(label:string){await act(async()=>{button(label).click()});}
async function render(id:string|null){
  fake.user=id?user(id):null;
  await act(async()=>{root.render(createElement(Component,{accountId:id}))});
}
function values(){return Array.from(container.querySelectorAll("input")).map(x=>x.value);}
async function review(){
  const form=container.querySelector("form");
  if(!form)throw Error("Missing form");
  await act(async()=>{form.dispatchEvent(new dom.window.Event("submit",{bubbles:true,cancelable:true}))});
}
async function prefill(){
  await click("Use my account details");
  expect(values()).toEqual(["Synthetic account-a","account-a@example.invalid","account-a@example.invalid"]);
}
function expectCleared(){
  expect(values()).toEqual(["","",""]);
  expect(container.textContent).not.toContain("account-a@example.invalid");
  expect(container.textContent).not.toContain("Synthetic account-a");
  expect(container.textContent).not.toContain("Your declaration has been recorded.");
  expect(container.textContent).not.toContain("Save receipt");
}
beforeAll(async()=>{
  vi.stubEnv("VITE_WITHDRAWAL_ENABLED","true");
  vi.stubEnv("VITE_WITHDRAWAL_TURNSTILE_SITE_KEY","test-site-key");
  vi.stubEnv("VITE_SUPABASE_URL","https://fixture.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY","sb_publishable_fixture");
  Component=(await import("../apps/web/src/features/legal/WithdrawalPage.tsx")).default;
});
beforeEach(async()=>{
  dom=new JSDOM('<div id="root"></div>',{url:"https://swatchwell.test/withdraw"});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
  container=document.getElementById("root") as HTMLDivElement;
  const {createRoot}=await import("react-dom/client");
  root=createRoot(container);
  fake.user=null;
  fake.profileRead.mockReset().mockImplementation(async(id:string)=>({data:{first_name:"Synthetic",last_name:id},error:null}));
  fake.submit.mockReset().mockImplementation(async(_url:unknown,_key:unknown,payload:{id:string})=>({id:payload.id,submittedAt:stamp,acknowledgement:"accepted"}));
});
afterEach(async()=>{await act(async()=>root.unmount());dom.window.close();});
afterAll(()=>{vi.unstubAllEnvs();});

describe("withdrawal form account boundary",()=>{
  it("clears a reviewed account-bound draft before a different account can submit it",async()=>{
    await render("account-a");await prefill();await review();
    expect(container.textContent).toContain("account-a@example.invalid");
    await render("account-b");expectCleared();
    expect(container.textContent).toContain("The account changed");
    expect(fake.submit).not.toHaveBeenCalled();
  });
  it("conceals an in-flight declaration after a switch and discards its late receipt",async()=>{
    await render("account-a");await prefill();await review();
    const pending=deferred<unknown>();
    fake.submit.mockImplementationOnce(()=>pending.promise);
    await click("Confirm withdrawal");
    expect(fake.submit).toHaveBeenCalledTimes(1);
    const id=fake.submit.mock.calls[0][2].id;
    await render("account-b");expectCleared();
    expect(container.textContent).toContain("may have been recorded");
    await act(async()=>pending.resolve({id,submittedAt:stamp,acknowledgement:"accepted"}));
    expectCleared();expect(fake.submit).toHaveBeenCalledTimes(1);
  });
  it("clears an accepted receipt when its originating account signs out",async()=>{
    await render("account-a");await prefill();await review();await click("Confirm withdrawal");
    expect(container.textContent).toContain("Your declaration has been recorded.");
    expect(container.textContent).toContain("account-a@example.invalid");
    await render(null);expectCleared();
    expect(container.textContent).toContain("may have been recorded");
  });
  it("rejects account prefill that finishes after the account changes",async()=>{
    await render("account-a");
    const pending=deferred<unknown>();
    fake.profileRead.mockImplementationOnce(()=>pending.promise);
    await click("Use my account details");
    expect(fake.profileRead).toHaveBeenCalledWith("account-a");
    await render("account-b");
    await act(async()=>pending.resolve({data:{first_name:"Synthetic",last_name:"account-a"},error:null}));
    expectCleared();expect(fake.submit).not.toHaveBeenCalled();
  });
  it("offers anonymous manual entry without a session or account lookup",async()=>{
    await render(null);
    expect(values()).toEqual(["","",""]);
    expect(container.textContent).toContain("You do not need to sign in");
    expect(container.textContent).not.toContain("Use my account details");
    expect(fake.profileRead).not.toHaveBeenCalled();
    await render("account-a");expect(values()).toEqual(["","",""]);
    expect(fake.profileRead).not.toHaveBeenCalled();
  });
});
