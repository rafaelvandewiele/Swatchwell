import {describe,it,expect,vi} from "vitest";
import {createClient} from "@supabase/supabase-js";
import {createTravelPlan,type TripInput,type ShoppingItem} from "@swatchwell/outfit-engine";
import {loadWebTravel,saveWebTravel,deleteWebTravel} from "../../apps/web/src/features/travel-capsule/travel-store";
import {loadWebShopping,saveWebShopping,deleteWebShopping} from "../../apps/web/src/features/shopping-check/shopping-store";
import {requireWebPremiumData,loadWebPremiumPhotos} from "../../apps/web/src/lib/premium-data";
vi.mock("../../apps/web/src/lib/premium-data",()=>({requireWebPremiumData:vi.fn(),loadWebPremiumPhotos:vi.fn()}));

describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION!=="1")("web/native version filters on real disposable PostgREST",()=>{
 it("preserves concurrent travel and shortlist edits, owner isolation, exact retries and Premium revocation",async()=>{
   const url=process.env.SWATCHWELL_LOCAL_URL!,anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
   const parsed=new URL(url);
   expect(["localhost","127.0.0.1","[::1]"]).toContain(parsed.hostname);
   expect(parsed.protocol).toBe("http:");expect(anon).toBeTruthy();expect(service).toBeTruthy();expect(anon).not.toBe(service);
   const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
   const admin=createClient(url,service,options),ids:string[]=[];
   const scoped=new Map<string,ReturnType<typeof createClient>>();
   const user=async()=>{
     const email="sync-"+crypto.randomUUID()+"@example.com",password="LocalOnly-"+crypto.randomUUID()+"!";
     const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
     expect(created.error).toBeNull();const id=created.data.user!.id;ids.push(id);
     const auth=createClient(url,anon,options);
     const signed=await auth.auth.signInWithPassword({email,password});
     expect(signed.error).toBeNull();
     const token=signed.data.session!.access_token;
     const client=createClient(url,anon,{accessToken:async()=>token});
     scoped.set(id,client);return {id,client};
   };
   const current=()=>true;
   vi.mocked(loadWebPremiumPhotos).mockResolvedValue({});
   vi.mocked(requireWebPremiumData).mockImplementation(async(accountId,valid)=>{
     const client=scoped.get(accountId);
     if(!client||!valid())throw Error("Account changed");
     const result=await client.from("profiles").select("is_premium").eq("id",accountId).single();
     if(result.error||result.data?.is_premium!==true||!valid())throw Error("Premium unavailable");
     return {client};
   });
   try{
     const a=await user(),b=await user(),free=await user();
     expect((await admin.from("profiles").update({premium_source:"subscription"}).in("id",[a.id,b.id])).error).toBeNull();
     const wardrobe=[{id:"shirt",name:"Oxford",category:"Shirts",color:"#ffffff"},{id:"pants",name:"Trousers",category:"Trousers",color:"#26364a"},{id:"shoes",name:"Loafers",category:"Shoes",color:"#765432"}];
     expect((await a.client.from("user_style_data").insert({user_id:a.id,wardrobe,saved_outfits:[]})).error).toBeNull();
     const first=await loadWebTravel(a.id,current);
     expect(first.plans).toEqual([]);expect(first.wardrobe.map(g=>g.item.id)).toEqual(["shirt","pants","shoes"]);
     const input:TripInput={destination:"Fixture city",startDate:"2026-12-10",endDate:"2026-12-11",tripType:"city",activities:["Sightseeing"],dressCode:"Casual",weather:""};
     const plan=createTravelPlan(input,first.wardrobe.map(g=>g.item));
     await saveWebTravel(a.id,plan,null,current);
     await expect(saveWebTravel(a.id,plan,null,current)).rejects.toBeTruthy();
     const initial=(await loadWebTravel(a.id,current)).plans[0];
     expect(initial.id).toBe(plan.id);expect(initial.plan.essentials).toEqual([]);
     const changes=["A","B"].map(name=>({...initial.plan,essentials:[{id:crypto.randomUUID(),name,packed:false}]}));
     const attempts=await Promise.allSettled(changes.map(next=>saveWebTravel(a.id,next,initial,current)));
     expect(attempts.map(x=>x.status).sort()).toEqual(["fulfilled","rejected"]);
     const winning=attempts.findIndex(x=>x.status==="fulfilled");
     const latest=(await loadWebTravel(a.id,current)).plans[0];
     expect(latest.plan.essentials).toEqual(changes[winning].essentials);
     expect(latest.updatedAt).not.toBe(initial.updatedAt);
     await expect(deleteWebTravel(a.id,initial,current)).rejects.toBeTruthy();
     await expect(saveWebTravel(b.id,latest.plan,latest,current)).rejects.toThrow();
     for(const user of [b,free]){
       expect((await user.client.from("user_travel_plans").select("id").eq("id",plan.id)).data).toEqual([]);
       expect((await user.client.from("user_travel_plans").update({plan}).eq("id",plan.id).select("id")).data).toEqual([]);
       expect((await user.client.from("user_travel_plans").delete().eq("id",plan.id).select("id")).data).toEqual([]);
     }
     expect((await free.client.from("user_travel_plans").insert({id:crypto.randomUUID(),user_id:free.id,plan})).error).not.toBeNull();
     expect((await loadWebTravel(a.id,current)).plans).toHaveLength(1);
     // A wardrobe deletion affects only the projected display until a user
     // explicitly updates the saved travel plan.
     expect((await a.client.from("user_style_data").update({wardrobe:wardrobe.filter(x=>x.id!=="pants")}).eq("user_id",a.id)).error).toBeNull();
     const projected=(await loadWebTravel(a.id,current)).plans[0];
     expect(projected.rawPlan.days.some(day=>day.itemIds.includes("pants"))).toBe(true);
     expect(projected.plan.days.some(day=>day.itemIds.includes("pants"))).toBe(false);
     expect(projected.updatedAt).toBe(latest.updatedAt);
     await deleteWebTravel(a.id,projected,current);
     expect((await loadWebTravel(a.id,current)).plans).toEqual([]);

     const item:ShoppingItem={name:"Fixture Oxford",category:"shirt",color:"#20334a",extraColors:["#ffffff"],pattern:"solid",brand:"",priceCents:2995};
     const entry=await saveWebShopping(a.id,item,null,current);
     const candidates=[{...item,name:"Oxford A"},{...item,name:"Oxford B"}];
     const saves=await Promise.allSettled(candidates.map(next=>saveWebShopping(a.id,next,entry,current)));
     expect(saves.map(x=>x.status).sort()).toEqual(["fulfilled","rejected"]);
     const saved=(await loadWebShopping(a.id,current)).shortlist[0];
     expect(saved.item.name).toBe(candidates[saves.findIndex(x=>x.status==="fulfilled")].name);
     expect(saved.updatedAt).not.toBe(entry.updatedAt);
     await expect(deleteWebShopping(a.id,entry,current)).rejects.toBeTruthy();
     for(const user of [b,free]){
       expect((await user.client.from("user_shopping_shortlist").select("id").eq("id",entry.id)).data).toEqual([]);
       expect((await user.client.from("user_shopping_shortlist").update({name:"Forbidden"}).eq("id",entry.id).select("id")).data).toEqual([]);
       expect((await user.client.from("user_shopping_shortlist").delete().eq("id",entry.id).select("id")).data).toEqual([]);
     }
     expect((await admin.from("profiles").update({premium_source:"none"}).eq("id",a.id)).error).toBeNull();
     await expect(loadWebShopping(a.id,current)).rejects.toThrow("Premium unavailable");
     await expect(loadWebTravel(a.id,current)).rejects.toThrow("Premium unavailable");
     expect((await a.client.from("user_shopping_shortlist").select("id").eq("id",entry.id)).data).toEqual([]);
     expect((await admin.from("profiles").update({premium_source:"subscription"}).eq("id",a.id)).error).toBeNull();
     await deleteWebShopping(a.id,saved,current);
     expect((await loadWebShopping(a.id,current)).shortlistCount).toBe(0);
   }finally{
     for(const id of ids)await admin.auth.admin.deleteUser(id);
   }
 },90000);
});
