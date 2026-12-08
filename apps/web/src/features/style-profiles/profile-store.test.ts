import {beforeEach,describe,it,expect,vi} from "vitest";
import {presetInput,PROFILE_LIMIT,type StyleProfile} from "@swatchwell/outfit-engine";
vi.mock("../../lib/premium-data",()=>({requireWebPremiumData:vi.fn()}));
import {requireWebPremiumData} from "../../lib/premium-data";
import {loadWebProfiles,listStyleProfiles,saveStyleProfile,deleteStyleProfile} from "./profile-store";

const owner="account-a",current=()=>true;
const original:StyleProfile={...presetInput("smart","Work",true),id:"profile-a",user_id:owner,revision:0,excluded_item_ids:["removed-piece"]};
const second:StyleProfile={...presetInput("sport","Sport",false),id:"profile-b",user_id:owner,revision:0};
type Result={data:unknown;error:Error|null;count?:number|null};
const verify=vi.mocked(requireWebPremiumData);
function fixture(){
 const result:{profiles:Result;style:Result;saved:Result;deleted:Result}={
   profiles:{data:[original,second],count:2,error:null},
   style:{data:{user_id:owner,wardrobe:[{id:"shirt",category:"Shirts",name:"Oxford",color:"#ffffff"}]},error:null},
   saved:{data:original,error:null},deleted:{data:{id:original.id,user_id:owner,revision:0},error:null}
 };
 const profiles={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn(async()=>result.profiles),delete:vi.fn().mockReturnThis(),single:vi.fn(async()=>result.deleted)};
 const style={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>result.style)};
 const rpcSingle=vi.fn(async()=>result.saved);
 const client={from:vi.fn((table:string)=>{if(table==="user_style_profiles")return profiles;if(table==="user_style_data")return style;throw Error("Unexpected table");}),rpc:vi.fn(()=>({single:rpcSingle}))};
 const verified={client} as unknown as Awaited<ReturnType<typeof requireWebPremiumData>>;
 verify.mockResolvedValue(verified);
 return {result,profiles,style,client,rpcSingle,verified};
}
beforeEach(()=>vi.resetAllMocks());
describe("web style-profile account and stale-draft checks",()=>{
 it("requires complete owner-scoped profiles and an owned wardrobe, including legacy exclusions",async()=>{
   const f=fixture();
   expect(await loadWebProfiles(owner,current)).toEqual({profiles:[original,second],wardrobe:[{id:"shirt",category:"shirt",name:"Oxford",color:"#ffffff"}]});
   expect(f.profiles.select).toHaveBeenCalledWith(expect.stringContaining("is_default"),{count:"exact"});
   expect(f.profiles.eq).toHaveBeenCalledWith("user_id",owner);
   expect(f.style.eq).toHaveBeenCalledWith("user_id",owner);
   expect(verify.mock.calls).toEqual([[owner,current],[owner,current]]);
   f.result.profiles={data:[original],count:2,error:null};
   await expect(listStyleProfiles(owner,current)).rejects.toThrow("complete style profiles");
   f.result.profiles={data:[{...original,user_id:"other"}],count:1,error:null};
   await expect(listStyleProfiles(owner,current)).rejects.toThrow();
   f.result.profiles={data:[original,{...second,is_default:true}],count:2,error:null};
   await expect(listStyleProfiles(owner,current)).rejects.toThrow();
   f.result.profiles={data:[original,second],count:2,error:null};
   f.result.style={data:{user_id:"other",wardrobe:[]},error:null};
   await expect(loadWebProfiles(owner,current)).rejects.toThrow("Wardrobe unavailable");
 });
 it("refuses a stale or deleted profile, a changed default and an over-limit create before the RPC",async()=>{
   const f=fixture();
   f.result.profiles={data:[{...original,name:"Changed on mobile"},second],count:2,error:null};
   await expect(saveStyleProfile(owner,original,original,original.id,current)).rejects.toThrow("Profile changed");
   await expect(deleteStyleProfile(owner,original,current)).rejects.toThrow("Profile changed");
   f.result.profiles={data:[{...original,is_default:false},{...second,is_default:true}],count:2,error:null};
   await expect(saveStyleProfile(owner,presetInput("formal","Dinner",true),null,original.id,current)).rejects.toThrow("Default profile changed");
   f.result.profiles={data:Array.from({length:PROFILE_LIMIT},(_,i)=>({...second,id:"id-"+i})),count:PROFILE_LIMIT,error:null};
   await expect(saveStyleProfile(owner,presetInput("formal","Dinner"),null,null,current)).rejects.toThrow("Profile limit");
   f.result.profiles={data:[{...original,revision:2},second],count:2,error:null};
   await expect(saveStyleProfile(owner,original,original,original.id,current)).rejects.toThrow("Profile changed");
   await expect(deleteStyleProfile(owner,original,current)).rejects.toThrow("Profile changed");
   expect(f.client.rpc).not.toHaveBeenCalled();expect(f.profiles.delete).not.toHaveBeenCalled();
 });
 it("validates the full acknowledgement and rechecks access without replaying an uncertain request",async()=>{
   const f=fixture();
   const changed={...original,name:"New name",revision:1};
   f.result.saved={data:changed,error:null};
   expect(await saveStyleProfile(owner,changed,original,original.id,current)).toEqual(changed);
   expect(f.client.rpc).toHaveBeenCalledExactlyOnceWith("save_my_style_profile_checked",{
     p_account_id:owner,p_id:original.id,p_expected_revision:0,p_expected_default_id:original.id,p_name:changed.name,p_is_default:true,p_preferred_categories:changed.preferred_categories,
     p_preferred_colours:changed.preferred_colours,p_formality:changed.formality,p_excluded_item_ids:changed.excluded_item_ids
   });
   f.result.saved={data:original,error:null};
   await expect(saveStyleProfile(owner,changed,original,original.id,current)).rejects.toThrow("confirmed");
   f.result.saved={data:changed,error:null};
   verify.mockResolvedValueOnce(f.verified).mockRejectedValueOnce(Error("Revoked"));
   await expect(saveStyleProfile(owner,changed,original,original.id,current)).rejects.toThrow("Revoked");
   f.rpcSingle.mockRejectedValueOnce(Error("Lost acknowledgement"));
   await expect(saveStyleProfile(owner,changed,original,original.id,current)).rejects.toThrow("Lost acknowledgement");
   expect(f.client.rpc).toHaveBeenCalledTimes(4);
 });
 it("does not mutate on a late preflight or foreign original and confirms a delete only for the exact owner",async()=>{
   const f=fixture();let active=true;
   f.profiles.order.mockImplementationOnce(async()=>{active=false;return f.result.profiles;});
   await expect(saveStyleProfile(owner,original,original,original.id,()=>active)).rejects.toThrow("Account changed");
   await expect(deleteStyleProfile(owner,{...original,user_id:"other"},current)).rejects.toThrow("Account changed");
   expect(f.client.rpc).not.toHaveBeenCalled();expect(f.profiles.delete).not.toHaveBeenCalled();
   await deleteStyleProfile(owner,original,current);
   expect(f.profiles.eq).toHaveBeenCalledWith("revision",0);
   expect(f.profiles.select).toHaveBeenCalledWith("id,user_id,revision");
   f.result.deleted={data:{id:original.id,user_id:"other"},error:null};
   await expect(deleteStyleProfile(owner,original,current)).rejects.toThrow("not deleted");
   expect(f.profiles.delete).toHaveBeenCalledTimes(2);
 });
});
