import { describe,expect,it } from "vitest";
import { createClient } from "@supabase/supabase-js";

// No production project or credentials may be used. The stack is disposable.
describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION !== "1")("local private style profiles",()=>{
 it("provides owner-scoped Premium CRUD, atomic defaults and account-bound writes",async()=>{
  const url=process.env.SWATCHWELL_LOCAL_URL!;
  expect(["localhost","127.0.0.1","[::1]"]).toContain(new URL(url).hostname);
  const anonKey=process.env.SWATCHWELL_LOCAL_ANON_KEY!,serviceKey=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
  expect(anonKey).toBeTruthy();expect(serviceKey).toBeTruthy();
  const options={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
  const admin=createClient(url,serviceKey,options);
  const anonymous=createClient(url,anonKey,options);
  const clients=[0,1,2].map(()=>createClient(url,anonKey,options));
  const ids:string[]=[];
  for(const [i,client] of clients.entries()){
    const email="style-profile-"+i+"-"+crypto.randomUUID()+"@example.com",password="LocalOnly-"+crypto.randomUUID()+"!";
    const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
    expect(created.error).toBeNull();
    const session=await client.auth.signInWithPassword({email,password});
    expect(session.error).toBeNull();ids.push(session.data.user!.id);
  }
  const [owner,other,free]=clients;
  const table="user_style_profiles";
  const rpc="save_my_style_profile";
  const upgrade=await admin.from("profiles").update({premium_source:"subscription"}).in("id",ids.slice(0,2)).select("id,is_premium");
  expect(upgrade.error).toBeNull();expect(upgrade.data?.length).toBe(2);expect(upgrade.data?.every(row=>row.is_premium)).toBe(true);
  const args=(accountId:string,name:string,isDefault:boolean,id:string|null=null)=>({
    p_account_id:accountId,p_id:id,p_name:name,p_is_default:isDefault,p_preferred_categories:["shirt","pants"],
    p_preferred_colours:["#20334a","#ffffff"],p_formality:"formal",p_excluded_item_ids:["owned-piece"],
  });
  const first=await owner.rpc(rpc,args(ids[0],"Office",true)).single();
  expect(first.error).toBeNull();expect(first.data).toMatchObject({name:"Office",user_id:ids[0],is_default:true,formality:"formal"});
  const firstId=first.data!.id;
  const second=await owner.rpc(rpc,args(ids[0],"Weekend",false)).single();
  expect(second.error).toBeNull();expect(second.data?.id).not.toBe(firstId);
  const secondId=second.data!.id;
  const read=async()=>await owner.from(table).select("*").order("name");
  expect((await read()).data?.length).toBe(2);
  const defaultId=async()=>{const result=await owner.from(table).select("id").eq("is_default",true).single();expect(result.error).toBeNull();return result.data?.id;};
  expect(await defaultId()).toBe(firstId);
  const switched=await owner.rpc(rpc,args(ids[0],"Weekend edited",true,secondId)).single();
  expect(switched.error).toBeNull();expect(switched.data?.id).toBe(secondId);
  expect(await defaultId()).toBe(secondId);
  expect((await read()).data?.find(x=>x.id===firstId)?.name).toBe("Office");
  // A uniqueness or validation failure after clearing the previous default
  // must roll the entire function back, including the default flag.
  expect((await owner.rpc(rpc,args(ids[0],"Office",true))).error).not.toBeNull();
  expect(await defaultId()).toBe(secondId);
  expect((await owner.rpc(rpc,{...args(ids[0],"Bad palette",true),p_preferred_colours:["red"]})).error).not.toBeNull();
  expect(await defaultId()).toBe(secondId);
  expect((await owner.rpc(rpc,{...args(ids[0],"Bad category",true),p_preferred_categories:["unknown"]})).error).not.toBeNull();
  expect(await defaultId()).toBe(secondId);
  // A concurrent save cannot create two default profiles.
  const concurrent=await Promise.all([owner.rpc(rpc,args(ids[0],"Office",true,firstId)),owner.rpc(rpc,args(ids[0],"Weekend edited",true,secondId))]);
  expect(concurrent.every(x=>x.error===null)).toBe(true);
  expect((await read()).data?.filter(x=>x.is_default)).toHaveLength(1);
  // Wrong-account requests and cross-account edits never mutate the original.
  expect((await owner.rpc(rpc,args(ids[1],"Wrong account",true))).error).not.toBeNull();
  expect((await other.rpc(rpc,args(ids[1],"Foreign edit",true,firstId))).error).not.toBeNull();
  expect((await free.rpc(rpc,args(ids[2],"Free",true))).error).not.toBeNull();
  expect((await anonymous.rpc(rpc,args(ids[0],"Anonymous",true))).error).not.toBeNull();
  expect((await anonymous.from(table).select("id")).error).not.toBeNull();
  for(const client of [other,free]){
    expect((await client.from(table).select("id").eq("id",firstId)).data).toEqual([]);
    expect((await client.from(table).update({name:"Forbidden"}).eq("id",firstId).select("id")).data).toEqual([]);
    expect((await client.from(table).delete().eq("id",firstId).select("id")).data).toEqual([]);
  }
  expect((await owner.from(table).update({user_id:ids[1]}).eq("id",firstId)).error).not.toBeNull();
  expect((await owner.from(table).insert({user_id:ids[1],name:"Foreign"})).error).not.toBeNull();
  expect((await read()).data?.length).toBe(2);
  expect((await admin.from("profiles").update({premium_source:"none"}).eq("id",ids[0])).error).toBeNull();
  expect((await read()).data).toEqual([]);
  expect((await owner.rpc(rpc,args(ids[0],"Downgraded",true))).error).not.toBeNull();
  expect((await admin.from("profiles").update({premium_source:"subscription"}).eq("id",ids[0])).error).toBeNull();
  expect((await owner.from(table).delete().eq("id",firstId).select("id").single()).data?.id).toBe(firstId);
  expect((await read()).data?.map(x=>x.id)).toEqual([secondId]);
 },60000);
});
