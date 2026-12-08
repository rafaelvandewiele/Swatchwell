import {describe,expect,it} from "vitest";
import {createClient} from "@supabase/supabase-js";

// Run only against the disposable stack, never a live Supabase project.
describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION!=="1")("atomic style-profile revisions",()=>{
 it("rejects stale edits/default choices/deletes and preserves legacy compatibility",async()=>{
  const url=process.env.SWATCHWELL_LOCAL_URL!;
  expect(["localhost","127.0.0.1","[::1]"]).toContain(new URL(url).hostname);
  const anonKey=process.env.SWATCHWELL_LOCAL_ANON_KEY!,serviceKey=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
  expect(anonKey).toBeTruthy();expect(serviceKey).toBeTruthy();
  const options={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
  const admin=createClient(url,serviceKey,options),anonymous=createClient(url,anonKey,options);
  const clients=[0,1,2].map(()=>createClient(url,anonKey,options)),ids:string[]=[];
  for(const [i,client] of clients.entries()){
   const email="profile-revision-"+i+"-"+crypto.randomUUID()+"@example.com",password="LocalOnly-"+crypto.randomUUID()+"!";
   expect((await admin.auth.admin.createUser({email,password,email_confirm:true})).error).toBeNull();
   const session=await client.auth.signInWithPassword({email,password});
   expect(session.error).toBeNull();ids.push(session.data.user!.id);
  }
  const [owner,other,free]=clients,table="user_style_profiles",rpc="save_my_style_profile_checked";
  expect((await admin.from("profiles").update({premium_source:"subscription"}).in("id",ids.slice(0,2))).error).toBeNull();
  const args=(name:string,isDefault:boolean,id:string|null=null,revision:number|null=null,defaultId:string|null=null,accountId=ids[0])=>({
   p_account_id:accountId,p_id:id,p_expected_revision:revision,p_expected_default_id:defaultId,p_name:name,p_is_default:isDefault,
   p_preferred_categories:["shirt","pants"],p_preferred_colours:["#20334a"],p_formality:"smart",p_excluded_item_ids:["owned-piece"]
  });
  const create=async(name:string,isDefault=false,defaultId:string|null=null)=>{
   const response=await owner.rpc(rpc,args(name,isDefault,null,null,defaultId)).single();
   expect(response.error).toBeNull();expect(response.data.revision).toBe(0);
   return response.data;
  };
  const read=async(id:string)=>{
   const response=await owner.from(table).select("*").eq("id",id).single();
   expect(response.error).toBeNull();return response.data;
  };
  const defaultId=async()=>{
   const response=await owner.from(table).select("id").eq("is_default",true).single();
   expect(response.error).toBeNull();return response.data.id;
  };
  const first=await create("Office",true),second=await create("Weekend"),third=await create("Sport");
  expect(await defaultId()).toBe(first.id);

  // Two clients submit edits using exactly the same captured revision.
  const competing=await Promise.all([
   owner.rpc(rpc,args("Office A",true,first.id,0,first.id)).single(),
   owner.rpc(rpc,args("Office B",true,first.id,0,first.id)).single()
  ]);
  expect(competing.filter(x=>x.error===null)).toHaveLength(1);
  expect(competing.filter(x=>x.error?.code==="40001")).toHaveLength(1);
  const latest=await read(first.id);expect(latest.revision).toBe(1);
  expect(["Office A","Office B"]).toContain(latest.name);
  expect((await owner.rpc(rpc,args("Stale office",true,first.id,0,first.id))).error?.code).toBe("40001");
  expect((await read(first.id)).name).toBe(latest.name);

  // Competing choices for the default must not both succeed.
  const defaults=await Promise.all([
   owner.rpc(rpc,args("Weekend",true,second.id,0,first.id)).single(),
   owner.rpc(rpc,args("Sport",true,third.id,0,first.id)).single()
  ]);
  expect(defaults.filter(x=>x.error===null)).toHaveLength(1);
  expect(defaults.filter(x=>x.error?.code==="40001")).toHaveLength(1);
  const selected=await defaultId();
  expect([second.id,third.id]).toContain(selected);
  expect(await read(first.id)).toMatchObject({revision:2,is_default:false});
  expect((await owner.from(table).select("id").eq("is_default",true)).data).toHaveLength(1);
  // A constraint violation must also roll back the old default change.
  const selectedBefore=await read(selected);
  expect((await owner.rpc(rpc,args(latest.name,true,null,null,selected))).error).not.toBeNull();
  expect(await defaultId()).toBe(selected);
  expect((await read(selected)).revision).toBe(selectedBefore.revision);

  // Old clients remain supported; their edits also advance the revision.
  const {p_expected_revision:unusedRevision,p_expected_default_id:unusedDefault,...legacy}=args("Legacy edit",false,first.id,2,selected);
  expect(unusedRevision).toBe(2);expect(unusedDefault).toBe(selected);
  const old=await owner.rpc("save_my_style_profile",legacy).single();
  expect(old.error).toBeNull();expect(old.data.revision).toBe(3);
  expect((await owner.rpc(rpc,args("Before legacy",false,first.id,2,selected))).error?.code).toBe("40001");
  const direct=await owner.from(table).update({name:"Direct edit"}).eq("id",first.id).select("revision").single();
  expect(direct.error).toBeNull();expect(direct.data.revision).toBe(4);
  expect((await owner.from(table).update({revision:0}).eq("id",first.id)).error).not.toBeNull();
  expect((await read(first.id)).revision).toBe(4);
  const staleDelete=await owner.from(table).delete().eq("id",first.id).eq("user_id",ids[0]).eq("revision",3).select("id");
  expect(staleDelete.error).toBeNull();expect(staleDelete.data).toEqual([]);

  // Neither knowing a UUID nor guessing the revision grants access.
  expect((await owner.rpc(rpc,args("Wrong account",false,null,null,null,ids[1]))).error).not.toBeNull();
  expect((await other.rpc(rpc,args("Foreign edit",false,first.id,4,null,ids[1]))).error).not.toBeNull();
  expect((await free.rpc(rpc,args("Free",false,null,null,null,ids[2]))).error).not.toBeNull();
  expect((await anonymous.rpc(rpc,args("Anonymous",false))).error).not.toBeNull();
  expect((await other.from(table).delete().eq("id",first.id).eq("revision",4).select("id")).data).toEqual([]);
  expect((await owner.rpc(rpc,args("Missing revision",false,first.id))).error).not.toBeNull();
  expect((await owner.rpc(rpc,args("Unexpected revision",false,null,0))).error).not.toBeNull();
  expect((await admin.from("profiles").update({premium_source:"none"}).eq("id",ids[0])).error).toBeNull();
  expect((await owner.rpc(rpc,args("Downgraded",false,first.id,4))).error).not.toBeNull();
  expect((await admin.from("profiles").update({premium_source:"subscription"}).eq("id",ids[0])).error).toBeNull();

  const deleted=await owner.from(table).delete().eq("id",first.id).eq("user_id",ids[0]).eq("revision",4).select("id,user_id,revision").single();
  expect(deleted.error).toBeNull();expect(deleted.data).toEqual({id:first.id,user_id:ids[0],revision:4});
  expect((await owner.rpc(rpc,args("Deleted",false,first.id,4))).error?.code).toBe("40001");
  expect(await defaultId()).toBe(selected);
 },60000);
});
