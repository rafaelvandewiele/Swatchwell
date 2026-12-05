import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

// No production project or credentials may be used. The stack is disposable.
describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION !== "1")("local private shopping shortlist",()=>{
  it("supports verified Premium CRUD while blocking free, anonymous and other Premium users",async()=>{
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
      const email="shopping-"+i+"-"+crypto.randomUUID()+"@example.com",password="LocalOnly-"+crypto.randomUUID()+"!";
      const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
      expect(created.error).toBeNull();
      const session=await client.auth.signInWithPassword({email,password});
      expect(session.error).toBeNull();ids.push(session.data.user!.id);
    }
    const [owner,other,free]=clients;
    const table="user_shopping_shortlist";
    const upgrade=await admin.from("profiles").update({premium_source:"subscription"}).in("id",ids.slice(0,2)).select("id,is_premium");
    expect(upgrade.error).toBeNull();expect(upgrade.data?.length).toBe(2);expect(upgrade.data?.every(row=>row.is_premium)).toBe(true);
    const values={name:"Striped Oxford",category:"shirt",color:"#20334a",extra_colors:["#ffffff"],pattern:"striped",brand:"Fixture",price_cents:2995};
    expect((await free.from(table).insert({...values,user_id:ids[2]})).error).not.toBeNull();
    expect((await anonymous.from(table).select("id")).error).not.toBeNull();
    expect((await owner.from(table).insert({...values,user_id:ids[1]})).error).not.toBeNull();
    const created=await owner.from(table).insert({...values,user_id:ids[0]}).select("*").single();
    expect(created.error).toBeNull();expect(created.data).toMatchObject({...values,user_id:ids[0]});
    const id=created.data!.id;
    const ownRead=await owner.from(table).select("*").eq("id",id).single();
    expect(ownRead.error).toBeNull();expect(ownRead.data?.name).toBe(values.name);
    for(const client of [other,free]){
      expect((await client.from(table).select("id").eq("id",id)).data).toEqual([]);
      expect((await client.from(table).update({name:"Forbidden"}).eq("id",id).select("id")).data).toEqual([]);
      expect((await client.from(table).delete().eq("id",id).select("id")).data).toEqual([]);
    }
    expect((await owner.from(table).update({user_id:ids[1]}).eq("id",id)).error).not.toBeNull();
    expect((await owner.from(table).update({price_cents:-1}).eq("id",id)).error).not.toBeNull();
    expect((await owner.from(table).update({extra_colors:["red"]}).eq("id",id)).error).not.toBeNull();
    const updated=await owner.from(table).update({name:"Edited Oxford",price_cents:4200,updated_at:new Date().toISOString()}).eq("id",id).select("*").single();
    expect(updated.error).toBeNull();expect(updated.data?.name).toBe("Edited Oxford");expect(updated.data?.price_cents).toBe(4200);
    // Loss of Premium immediately blocks existing data and writes; no UI trust.
    const downgrade=await admin.from("profiles").update({premium_source:"none"}).eq("id",ids[0]);
    expect(downgrade.error).toBeNull();
    expect((await owner.from(table).select("id").eq("id",id)).data).toEqual([]);
    expect((await owner.from(table).insert({...values,user_id:ids[0]})).error).not.toBeNull();
    expect((await admin.from("profiles").update({premium_source:"subscription"}).eq("id",ids[0])).error).toBeNull();
    const removed=await owner.from(table).delete().eq("id",id).select("id").single();
    expect(removed.error).toBeNull();expect(removed.data?.id).toBe(id);
    expect((await owner.from(table).select("id").eq("id",id)).data).toEqual([]);
  },60000);
});
