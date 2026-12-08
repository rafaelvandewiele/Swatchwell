import {beforeEach,describe,it,expect,vi} from "vitest";
import {createEmptyWeeklyPlan,presetInput,type StyleProfile} from "@swatchwell/outfit-engine";
vi.mock("./native-premium",()=>({requireNativePremium:vi.fn()}));
vi.mock("./native-premium-data",()=>({loadNativePremiumPhotos:vi.fn()}));
vi.mock("./native-rotation-store",()=>({loadNativeGarmentStatuses:vi.fn()}));
vi.mock("./native-wear-history",()=>({readNativeWearRevision:vi.fn(),mutateNativePlannerWear:vi.fn()}));
import {requireNativePremium} from "./native-premium";
import {loadNativePremiumPhotos} from "./native-premium-data";
import {loadNativeGarmentStatuses} from "./native-rotation-store";
import {readNativeWearRevision,mutateNativePlannerWear} from "./native-wear-history";
import {loadNativeWeek,saveNativeWeek,saveNativeWear} from "./native-week-store";
import {readNativeWeek} from "./native-week-model";

const owner="account-a",week="2026-12-07",current=()=>true;
const profile:StyleProfile={...presetInput("smart","Work",true),id:"profile-a",user_id:owner};
const days=(start=week)=>createEmptyWeeklyPlan(start).days.map(day=>({date:day.date,occasion:day.occasion,weather:day.weather,pinned:false,item_ids:null,worn_at:null}));
const row=(start=week)=>({id:"plan-"+start,user_id:owner,week_start:start,plan_revision:3,days:days(start),repeat_avoidance_weeks:4});
type Result={data:unknown;error:Error|null;count?:number|null};
const verify=vi.mocked(requireNativePremium),photos=vi.mocked(loadNativePremiumPhotos),statuses=vi.mocked(loadNativeGarmentStatuses),revision=vi.mocked(readNativeWearRevision),wear=vi.mocked(mutateNativePlannerWear);
function fixture(){
 const result:{style:Result;plan:Result;history:Result;profiles:Result;saved:Result|null}={
   style:{data:{user_id:owner,wardrobe:[{id:"shirt",category:"Shirts",name:"Oxford",color:"#ffffff",imageKey:"shirt"}],saved_outfits:[],color_profile:null},error:null},
   plan:{data:row(),error:null},history:{data:[row("2026-11-30")],count:1,error:null},profiles:{data:[profile],count:1,error:null},saved:null
 };
 let payload:Record<string,unknown>={},writing=false;
 const plans={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),gte:vi.fn().mockReturnThis(),lt:vi.fn().mockReturnThis(),order:vi.fn(async()=>result.history),
   update:vi.fn((value:Record<string,unknown>)=>{payload=value;writing=true;return plans;}),
   insert:vi.fn((value:Record<string,unknown>)=>{payload=value;writing=true;return plans;}),
   maybeSingle:vi.fn(async()=>writing?result.saved??{data:{...row(),...payload,plan_revision:4},error:null}:result.plan),
   single:vi.fn(async()=>result.saved??{data:{...row(),...payload,plan_revision:0},error:null})};
 const style={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>result.style)};
 const profiles={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn(async()=>result.profiles)};
 const client={from:vi.fn((table:string)=>{if(table==="user_weekly_plans")return plans;if(table==="user_style_data")return style;if(table==="user_style_profiles")return profiles;throw Error("Unexpected table");})};
 const verified={client,accountId:owner,plan:{role:"user",premium:true},token:"pinned"} as unknown as Awaited<ReturnType<typeof requireNativePremium>>;
 verify.mockResolvedValue(verified);photos.mockResolvedValue({shirt:"signed"});statuses.mockResolvedValue([{id:"status",userId:owner,itemId:"shirt",status:"laundry",updatedAt:"2026-12-08T12:00:00Z"}]);revision.mockResolvedValue(9);wear.mockResolvedValue({legacyPreserved:false});
 return {result,plans,style,profiles,client,verified};
}
beforeEach(()=>vi.resetAllMocks());
describe("native weekly planner data boundary",()=>{
 it("reads a complete owned week, paginated availability, exact profiles and private photos",async()=>{
   const f=fixture();
   const snapshot=await loadNativeWeek(owner,week,current);
   expect(snapshot.week.stamp?.revision).toBe(3);
   expect(snapshot.history).toHaveLength(7);
   expect(snapshot.profiles).toEqual([profile]);expect(snapshot.unavailable).toEqual(new Set(["shirt"]));
   expect(snapshot.photos).toEqual({shirt:"signed"});expect(snapshot.wearRevision).toBe(9);
   expect(statuses).toHaveBeenCalledExactlyOnceWith(f.verified,owner,current);
   expect(photos).toHaveBeenCalledExactlyOnceWith(f.client,owner,[{id:"shirt",imageKey:"shirt"}],current);
   expect(verify.mock.calls).toEqual([[owner,current],[owner,current]]);
 });
 it("refuses invalid dates, foreign rows and truncated history or preference lists",async()=>{
   const f=fixture();
   await expect(loadNativeWeek(owner,"2026-12-08",current)).rejects.toThrow("Invalid week");
   expect(verify).not.toHaveBeenCalled();
   f.result.plan={data:{...row(),user_id:"other"},error:null};
   await expect(loadNativeWeek(owner,week,current)).rejects.toThrow("owner or week");
   f.result.plan={data:row(),error:null};
   f.result.history={data:[],count:1,error:null};
   await expect(loadNativeWeek(owner,week,current)).rejects.toThrow("complete weekly history");
   f.result.history={data:[row("2026-11-30")],count:1,error:null};
   f.result.profiles={data:[profile],count:2,error:null};
   await expect(loadNativeWeek(owner,week,current)).rejects.toThrow("complete style profiles");
   expect(photos).not.toHaveBeenCalled();
 });
 it("saves only the exact week/revision and confirms the complete returned payload",async()=>{
   const f=fixture(),snapshot=readNativeWeek(week,row());
   const edited=snapshot.days.map((day,i)=>i===0?{...day,occasion:"Formal" as const}:day);
   expect((await saveNativeWeek(owner,snapshot,edited,2,current)).days[0].occasion).toBe("Formal");
   expect(f.plans.eq.mock.calls).toEqual([["user_id",owner],["id",row().id],["week_start",week],["plan_revision",3]]);
   f.result.saved={data:{...row(),plan_revision:4},error:null};
   await expect(saveNativeWeek(owner,snapshot,edited,2,current)).rejects.toThrow("confirmed");
   expect(f.plans.update).toHaveBeenCalledTimes(2);
   expect(f.plans.insert).not.toHaveBeenCalled();
 });
 it("does not confirm a mutation after lost Premium access",async()=>{
   const f=fixture(),snapshot=readNativeWeek(week,row());
   verify.mockResolvedValueOnce(f.verified).mockRejectedValueOnce(Error("Revoked"));
   await expect(saveNativeWeek(owner,snapshot,snapshot.days,4,current)).rejects.toThrow("Revoked");
   expect(f.plans.update).toHaveBeenCalledTimes(1);
 });
 it("records worn outfits with the verified context and checks access before confirming",async()=>{
   const f=fixture(),snapshot=await loadNativeWeek(owner,week,current);
   const command={action:"planner_undo" as const,wornOn:week};
   expect(await saveNativeWear(owner,snapshot,command,current)).toEqual({legacyPreserved:false});
   expect(wear).toHaveBeenCalledExactlyOnceWith(f.verified,owner,snapshot.week.stamp,9,command,current);
   verify.mockResolvedValueOnce(f.verified).mockRejectedValueOnce(Error("Revoked"));
   await expect(saveNativeWear(owner,snapshot,command,current)).rejects.toThrow("Revoked");
   expect(wear).toHaveBeenCalledTimes(2);
 });
});
