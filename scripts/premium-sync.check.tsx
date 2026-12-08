import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {act,createElement} from "react";
import type {Root} from "react-dom/client";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {createTravelPlan,readTravelStorageRow,projectTravelStorageRow,type TravelPlan,type ShoppingStorageEntry,presetInput,type StyleProfile} from "@swatchwell/outfit-engine";
import type {WebTravelSnapshot} from "../apps/web/src/features/travel-capsule/travel-store";
import type {WebShoppingSnapshot} from "../apps/web/src/features/shopping-check/shopping-store";
import {useWebPremiumResource} from "../apps/web/src/lib/use-web-premium-resource";
import TravelCapsule from "../apps/web/src/features/travel-capsule/TravelCapsule";
import ShoppingCheck from "../apps/web/src/features/shopping-check/ShoppingCheck";
import {shoppingText} from "../apps/web/src/features/shopping-check/shopping-copy";
import StyleProfilesPage from "../apps/web/src/features/style-profiles/StyleProfilesPage";
import {profileText} from "../apps/web/src/features/style-profiles/profile-copy";
import type {WebProfilesSnapshot} from "../apps/web/src/features/style-profiles/profile-store";
import {useStyleProfiles} from "../apps/web/src/features/style-profiles/useStyleProfiles";

const runtime=process.env.SWATCHWELL_SESSION_TEST_RUNTIME;
if(!runtime)throw Error("Temporary jsdom runtime required");
const {JSDOM}=createRequire(resolve(runtime,"package.json"))("jsdom");
const fake=vi.hoisted(()=>({loadTravel:vi.fn(),saveTravel:vi.fn(),deleteTravel:vi.fn(),loadShopping:vi.fn(),saveShopping:vi.fn(),deleteShopping:vi.fn(),loadProfiles:vi.fn(),saveProfile:vi.fn(),deleteProfile:vi.fn(),listProfiles:vi.fn()}));
vi.mock("../apps/web/src/lib/use-style-data-refresh",()=>({useStyleDataRefresh:()=>{}}));
vi.mock("../apps/web/src/lib/i18n.tsx",()=>({useI18n:()=>({language:"en",t:(x:string)=>x}),translateCategory:(x:string)=>x}));
vi.mock("../apps/web/src/features/travel-capsule/travel-store",()=>({loadWebTravel:fake.loadTravel,saveWebTravel:fake.saveTravel,deleteWebTravel:fake.deleteTravel}));
vi.mock("../apps/web/src/features/shopping-check/shopping-store",()=>({loadWebShopping:fake.loadShopping,saveWebShopping:fake.saveShopping,deleteWebShopping:fake.deleteShopping}));
vi.mock("../apps/web/src/features/style-profiles/profile-store",async importOriginal=>{
 const original=await importOriginal<typeof import("../apps/web/src/features/style-profiles/profile-store")>();
 return {...original,loadWebProfiles:fake.loadProfiles,saveStyleProfile:fake.saveProfile,deleteStyleProfile:fake.deleteProfile,listStyleProfiles:fake.listProfiles};
});
const owner="account-a",stamp="2026-12-08T12:00:00.123456+00:00";
const wardrobe=[
 {item:{id:"shirt",name:"Oxford",category:"shirt" as const,color:"#ffffff"},categoryLabel:"Shirts",brand:"",imageKey:""},
 {item:{id:"pants",name:"Trousers",category:"pants" as const,color:"#26364a"},categoryLabel:"Trousers",brand:"",imageKey:""},
 {item:{id:"shoes",name:"Loafers",category:"shoes" as const,color:"#765432"},categoryLabel:"Shoes",brand:"",imageKey:""}
];
const ownedIds=new Set(wardrobe.map(g=>g.item.id));
const shopping:ShoppingStorageEntry={id:"saved-shirt",updatedAt:stamp,item:{name:"Saved Oxford",category:"shirt",color:"#20334a",extraColors:[],pattern:"solid",brand:"",priceCents:null}};
const travelEntry=(plan:TravelPlan,updatedAt=stamp)=>projectTravelStorageRow(readTravelStorageRow({id:plan.id,user_id:owner,plan,updated_at:updatedAt},owner),ownedIds);
const makePlan=()=>createTravelPlan({destination:"Fixture city",startDate:"2026-12-10",endDate:"2026-12-11",tripType:"city",activities:["Sightseeing"],dressCode:"Casual",weather:""},wardrobe.map(g=>g.item));
const profile:StyleProfile={...presetInput("smart","Work",true),id:"profile-a",user_id:owner,revision:0,excluded_item_ids:["missing-shirt"]};
let travel:WebTravelSnapshot,shop:WebShoppingSnapshot,profiles:WebProfilesSnapshot;
let root:Root,dom:InstanceType<typeof JSDOM>,container:HTMLDivElement;
function deferred<T>(){let resolve!:(value:T)=>void,reject!:(reason:unknown)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
function button(label:string){
 const node=Array.from(container.querySelectorAll("button")).find(el=>el.textContent?.trim()===label);
 if(!node)throw Error("Missing button: "+label);
 return node;
}
async function click(label:string){await act(async()=>{button(label).click()});}
async function mount(node:ReturnType<typeof createElement>){await act(async()=>{root.render(node)});}
beforeEach(async()=>{
 dom=new JSDOM('<div id="root"></div>',{url:"https://swatchwell.test/dashboard"});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.confirm=()=>true;
 container=document.getElementById("root") as HTMLDivElement;
 root=(await import("react-dom/client")).createRoot(container);
 vi.resetAllMocks();
 travel={wardrobe,plans:[travelEntry(makePlan())],photos:{}};
 shop={wardrobe,shortlist:[shopping],shortlistCount:1,photos:{}};
 fake.loadTravel.mockImplementation(async()=>travel);
 fake.loadShopping.mockImplementation(async()=>shop);
 profiles={profiles:[profile],wardrobe:wardrobe.map(g=>g.item)};
 fake.loadProfiles.mockImplementation(async()=>profiles);
 fake.listProfiles.mockImplementation(async()=>profiles.profiles);
});
afterEach(async()=>{await act(async()=>root.unmount());dom.window.close();});
describe("web Premium cross-device state",()=>{
 it("hides another account immediately and discards late loads and mutations",async()=>{
   const a=deferred<string>(),b=deferred<string>(),write=deferred<void>();
   const loaderA=vi.fn(()=>a.promise),loaderB=vi.fn(()=>b.promise);
   let scope:ReturnType<typeof useWebPremiumResource<string>>;
   function Harness({id,loader}:{id:string;loader:()=>Promise<string>}){
     scope=useWebPremiumResource(id,loader);
     return createElement("div",null,scope.data??"loading");
   }
   await mount(createElement(Harness,{id:"a",loader:loaderA}));
   await mount(createElement(Harness,{id:"b",loader:loaderB}));
   await act(async()=>b.resolve("account-b data"));
   expect(container.textContent).toBe("account-b data");
   await act(async()=>a.resolve("account-a private data"));
   expect(container.textContent).toBe("account-b data");
   let finished:Promise<boolean>|undefined;
   await act(async()=>{finished=scope.mutate(async()=>{await write.promise;});});
   await mount(createElement(Harness,{id:"c",loader:async()=>"account-c data"}));
   await act(async()=>write.resolve());
   expect(await finished).toBe(false);expect(container.textContent).toBe("account-c data");
 });
 it("serializes writes, defers refresh and reloads after an uncertain response",async()=>{
   const pending=deferred<void>();
   let state="original";
   const loader=vi.fn(async()=>state);
   let scope:ReturnType<typeof useWebPremiumResource<string>>;
   function Harness(){scope=useWebPremiumResource(owner,loader);return createElement("div",null,scope.data??"none");}
   await mount(createElement(Harness));
   let result:Promise<boolean>|undefined;
   await act(async()=>{result=scope.mutate(async()=>{await pending.promise;});});
   await act(async()=>{await scope.reload();});
   expect(loader).toHaveBeenCalledTimes(1);
   const second=vi.fn(async()=>{});
   await act(async()=>{expect(await scope.mutate(second)).toBe(false);});
   expect(second).not.toHaveBeenCalled();
   state="committed despite network failure";
   await act(async()=>pending.reject(Error("lost response")));
   expect(await result).toBe(false);
   expect(container.textContent).toBe(state);expect(scope!.mutationFailed).toBe(true);
   expect(loader).toHaveBeenCalledTimes(2);
 });
 it("does not overwrite a shortlisted item changed on another device while the editor is open",async()=>{
   await mount(createElement(ShoppingCheck,{accountId:owner}));
   await click(shoppingText("en","edit"));
   const field=()=>container.querySelector<HTMLInputElement>('.shopping-form input')!;
   expect(field().value).toBe(shopping.item.name);
   const changed={...shopping,updatedAt:"2026-12-08T12:00:01.000Z",item:{...shopping.item,name:"Changed on mobile"}};
   shop={...shop,shortlist:[changed]};
   await click("Reload latest data");
   expect(field().value).toBe(shopping.item.name);
   expect(container.textContent).toContain("changed on another device");
   expect(button(shoppingText("en","update")).disabled).toBe(true);
   expect(fake.saveShopping).not.toHaveBeenCalled();
   await click(shoppingText("en","edit"));
   expect(field().value).toBe(changed.item.name);
   expect(button(shoppingText("en","update")).disabled).toBe(false);
   fake.saveShopping.mockImplementation(async(_owner,_item,original)=>{expect(original).toEqual(changed);return changed;});
   await click(shoppingText("en","update"));
   expect(fake.saveShopping).toHaveBeenCalledTimes(1);
 });
 it("keeps a generated travel ID after a lost response and opens the already saved trip instead of inserting again",async()=>{
   await mount(createElement(TravelCapsule,{accountId:owner}));
   const oldId=travel.plans[0].id;
   fake.saveTravel.mockImplementation(async(_owner,plan,original)=>{
     expect(original).toBeNull();expect(plan.id).not.toBe(oldId);
     travel={...travel,plans:[travelEntry(plan,"2026-12-08T12:01:00Z"),...travel.plans]};
     throw Error("lost acknowledgement");
   });
   await click("Generate packing list");
   expect(fake.saveTravel).toHaveBeenCalledTimes(1);
   expect(container.textContent).toContain("previous creation may already have succeeded");
   expect(button("Generate packing list").disabled).toBe(true);
   await click("Open the saved trip");
   expect(container.textContent).not.toContain("previous creation may already have succeeded");
   expect(fake.saveTravel).toHaveBeenCalledTimes(1);
   expect(travel.plans).toHaveLength(2);
 });
 it("adds a suggested essential unpacked and counts it only once after the confirmed refresh",async()=>{
   await mount(createElement(TravelCapsule,{accountId:owner}));
   fake.saveTravel.mockImplementation(async(_owner,plan,original)=>{
     expect(original.id).toBe(travel.plans[0].id);
     expect(plan.essentials).toHaveLength(1);
     expect(plan.essentials[0]).toMatchObject({name:"Socks",packed:false});
     travel={...travel,plans:[travelEntry(plan,"2026-12-08T12:02:00Z")]};
   });
   await click("Add essential: Socks");
   expect(fake.saveTravel).toHaveBeenCalledTimes(1);
   expect(Array.from(container.querySelectorAll("button")).some(x=>x.textContent==="Add essential: Socks")).toBe(false);
   expect(container.querySelector(".travel-essential input")?.getAttribute("type")).toBe("checkbox");
   expect((container.querySelector(".travel-essential input") as HTMLInputElement).checked).toBe(false);
 });
 it("retains a stale profile draft but refuses to overwrite a newer mobile edit",async()=>{
   await mount(createElement(StyleProfilesPage,{accountId:owner}));
   await click(profileText("en","edit"));
   const field=()=>container.querySelector<HTMLInputElement>('.style-editor input')!;
   expect(field().value).toBe("Work");
   const updated={...profile,name:"Changed on mobile",revision:1};
   profiles={...profiles,profiles:[updated]};
   await click("Reload latest data");
   expect(field().value).toBe("Work");
   expect(container.textContent).toContain("changed on another device");
   expect(button(profileText("en","save")).disabled).toBe(true);
   expect(fake.saveProfile).not.toHaveBeenCalled();
   await click(profileText("en","edit"));
   expect(field().value).toBe(updated.name);
   expect(button(profileText("en","save")).disabled).toBe(false);
   fake.saveProfile.mockResolvedValue(updated);
   await click(profileText("en","save"));
   expect(fake.saveProfile).toHaveBeenCalledTimes(1);
   expect(fake.saveProfile.mock.calls[0][2]).toEqual(updated);
 });
 it("requires explicit review of a new default and preserves a draft after a lost create acknowledgement",async()=>{
   profiles={...profiles,profiles:[]};
   await mount(createElement(StyleProfilesPage,{accountId:owner}));
   await click(profileText("en","create"));
   profiles={...profiles,profiles:[profile]};
   await click("Reload latest data");
   expect(button(profileText("en","save")).disabled).toBe(true);
   await click(profileText("en","confirmDefault"));
   expect(button(profileText("en","save")).disabled).toBe(false);
   fake.saveProfile.mockImplementation(async(_owner,input)=>{
     profiles={...profiles,profiles:[{...profile,is_default:false},{...input,id:"created",user_id:owner}]};
     throw Error("Lost acknowledgement");
   });
   await click(profileText("en","save"));
   expect(fake.saveProfile).toHaveBeenCalledTimes(1);
   expect(button(profileText("en","save")).disabled).toBe(true);
   expect(container.textContent).toContain("could not be confirmed");
   expect(profiles.profiles).toHaveLength(2);
   expect(container.querySelector(".style-editor")).not.toBeNull();
 });
 it("only clears missing wardrobe exclusions on an explicit action and resets drafts for a different account",async()=>{
   await mount(createElement(StyleProfilesPage,{accountId:owner}));
   await click(profileText("en","edit"));
   expect(container.textContent).toContain(profileText("en","missingExclusions"));
   await click(profileText("en","clearMissingExclusions"));
   expect(container.textContent).not.toContain(profileText("en","missingExclusions"));
   fake.saveProfile.mockImplementation(async(_owner,input)=>{expect(input.excluded_item_ids).toEqual([]);return {...profile,...input};});
   await click(profileText("en","save"));
   expect(fake.saveProfile).toHaveBeenCalledTimes(1);
   await click(profileText("en","edit"));
   profiles={...profiles,profiles:[]};
   await mount(createElement(StyleProfilesPage,{accountId:"account-b"}));
   expect(container.querySelector(".style-editor")).toBeNull();
   expect(container.textContent).not.toContain("Work");
 });
 it("does not silently switch a deleted selection to a new default and hides preferences on a failed read",async()=>{
   let selection:ReturnType<typeof useStyleProfiles>;
   function Harness(){selection=useStyleProfiles(owner,true);return createElement("div",null,selection.profile?.name??"none");}
   await mount(createElement(Harness));
   expect(container.textContent).toBe("Work");
   await act(async()=>selection.select(profile.id));
   profiles={...profiles,profiles:[{...profile,id:"new-default",name:"New default"}]};
   await act(async()=>{await selection.reload();});
   expect(selection!.selection).toBe(profile.id);expect(selection!.profile).toBeNull();
   fake.listProfiles.mockRejectedValueOnce(Error("Unavailable"));
   await act(async()=>{await selection.reload();});
   expect(selection!.error).toBe(true);expect(selection!.profiles).toEqual([]);
 });
});
