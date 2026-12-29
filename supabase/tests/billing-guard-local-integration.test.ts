import {describe,expect,it} from "vitest";
import {createClient} from "@supabase/supabase-js";

// Run only against the explicitly disposable local stack. No Stripe requests
// or live account deletion is performed by these database/Storage tests.
describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION!=="1")("local billing operation guard",()=>{
  it("serializes checkout and deletion, fences uploads, and preserves account isolation",async()=>{
    const url=process.env.SWATCHWELL_LOCAL_URL!;
    expect(["localhost","127.0.0.1","[::1]"]).toContain(new URL(url).hostname);
    const anonKey=process.env.SWATCHWELL_LOCAL_ANON_KEY!,serviceKey=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
    expect(anonKey).toBeTruthy();expect(serviceKey).toBeTruthy();
    const options={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
    const admin=createClient(url,serviceKey,options),anonymous=createClient(url,anonKey,options);
    const clients=[createClient(url,anonKey,options),createClient(url,anonKey,options)];
    const ids:string[]=[];
    const table="billing_operation_leases";
    const claim=(userId:string,kind:"checkout"|"deletion",leaseId=crypto.randomUUID(),hash:string|null=null)=>({
      p_user_id:userId,p_kind:kind,p_lease_id:leaseId,p_confirmation_hash:hash
    });
    const runClaim=async(args:ReturnType<typeof claim>)=>{
      const result=await admin.rpc("claim_billing_operation",args);
      expect(result.error).toBeNull();return result.data;
    };
    const release=async(userId:string,leaseId:string)=>{
      const result=await admin.rpc("release_billing_operation",{p_user_id:userId,p_lease_id:leaseId});
      expect(result.error).toBeNull();return result.data;
    };
    const reserve=(userId:string,hash:string)=>admin.rpc("reserve_account_deletion_confirmation",{p_user_id:userId,p_token_hash:hash});
    const bytes=new Uint8Array([137,80,78,71,13,10,26,10]);
    const photo=()=>new Blob([bytes],{type:"image/png"});
    const bucket="wardrobe-photos";
    try{
      for(const client of clients){
        const email="billing-guard-"+crypto.randomUUID()+"@example.test",password="LocalOnly-"+crypto.randomUUID()+"!";
        const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
        expect(created.error).toBeNull();ids.push(created.data.user!.id);
        expect((await client.auth.signInWithPassword({email,password})).error).toBeNull();
      }
      const [ownerId,otherId]=ids,[owner,other]=clients;
      const a=claim(ownerId,"checkout"),b=claim(ownerId,"checkout");
      for(const client of [anonymous,owner,other]){
        expect((await client.rpc("claim_billing_operation",a)).error).not.toBeNull();
        expect((await client.rpc("release_billing_operation",{p_user_id:ownerId,p_lease_id:a.p_lease_id})).error).not.toBeNull();
        expect((await client.rpc("reserve_account_deletion_confirmation",{p_user_id:ownerId,p_token_hash:"a".repeat(64)})).error).not.toBeNull();
      }
      const concurrent=await Promise.all([runClaim(a),runClaim(b)]);
      expect([...concurrent].sort()).toEqual(["acquired","busy"]);
      const winner=concurrent[0]==="acquired"?a:b,loser=concurrent[0]==="acquired"?b:a;
      expect(await release(ownerId,loser.p_lease_id)).toBe(false);
      const independent=claim(otherId,"checkout");
      expect(await runClaim(independent)).toBe("acquired");
      expect(await release(otherId,independent.p_lease_id)).toBe(true);
      const [r1,r2]=await Promise.all([reserve(ownerId,"a".repeat(64)),reserve(ownerId,"b".repeat(64))]);
      expect(r1.error).toBeNull();expect(r2.error).toBeNull();
      expect([r1.data,r2.data].sort()).toEqual(["rate_limited","reserved"]);
      const hash=r1.data==="reserved"?"a".repeat(64):"b".repeat(64);
      const invalid=hash.startsWith("a")?"b".repeat(64):"a".repeat(64);
      const requests=await admin.from("account_deletion_requests").select("token_hash").eq("user_id",ownerId);
      expect(requests.error).toBeNull();expect(requests.data).toEqual([{token_hash:hash}]);
      expect(await runClaim(claim(ownerId,"deletion",crypto.randomUUID(),invalid))).toBe("invalid_confirmation");
      expect(await runClaim(claim(ownerId,"deletion",crypto.randomUUID(),hash))).toBe("busy");
      const firstPhoto=ownerId+"/before.png";
      expect((await owner.storage.from(bucket).upload(firstPhoto,photo())).error).toBeNull();
      expect(await release(ownerId,winner.p_lease_id)).toBe(true);
      const deleteA=claim(ownerId,"deletion",crypto.randomUUID(),hash),deleteB=claim(ownerId,"deletion",crypto.randomUUID(),hash);
      const claims=await Promise.all([runClaim(deleteA),runClaim(deleteB)]);
      expect([...claims].sort()).toEqual(["acquired","busy"]);
      const deleting=claims[0]==="acquired"?deleteA:deleteB,failed=claims[0]==="acquired"?deleteB:deleteA;
      expect(await release(ownerId,failed.p_lease_id)).toBe(false);
      expect(await runClaim(claim(ownerId,"checkout"))).toBe("deletion_pending");
      expect((await reserve(ownerId,"c".repeat(64))).data).toBe("busy");
      expect((await owner.from(table).select("user_id,kind")).data).toEqual([{user_id:ownerId,kind:"deletion"}]);
      expect((await other.from(table).select("user_id,kind").eq("user_id",ownerId)).data).toEqual([]);
      expect((await owner.from(table).select("lease_id")).error).not.toBeNull();
      expect((await anonymous.from(table).select("user_id,kind")).error).not.toBeNull();
      expect((await owner.from(table).delete().eq("user_id",ownerId)).error).not.toBeNull();
      expect((await owner.storage.from(bucket).upload(ownerId+"/after.png",photo())).error).not.toBeNull();
      expect((await owner.storage.from(bucket).upload(firstPhoto,photo(),{upsert:true})).error).not.toBeNull();
      expect((await owner.storage.from(bucket).download(firstPhoto)).error).toBeNull();
      expect((await other.storage.from(bucket).upload(otherId+"/allowed.png",photo())).error).toBeNull();
      expect((await owner.storage.from(bucket).remove([firstPhoto])).error).toBeNull();
      expect(await release(ownerId,deleting.p_lease_id)).toBe(true);
      expect(await runClaim(claim(ownerId,"checkout"))).toBe("deletion_pending");
      const resumed=claim(ownerId,"deletion",crypto.randomUUID(),hash);
      expect(await runClaim(resumed)).toBe("acquired");
      expect(await release(ownerId,deleting.p_lease_id)).toBe(false);
      // Advance the persisted lease only in this isolated test, then reclaim.
      expect((await admin.from(table).update({lease_until:new Date(Date.now()-1000).toISOString()}).eq("user_id",ownerId)).error).toBeNull();
      const retry=claim(ownerId,"deletion",crypto.randomUUID(),hash);
      expect(await runClaim(retry)).toBe("acquired");
      expect(await release(ownerId,resumed.p_lease_id)).toBe(false);
      expect(await release(ownerId,retry.p_lease_id)).toBe(true);
      expect((await admin.from("account_deletion_requests").update({created_at:new Date(Date.now()-31*60000).toISOString(),expires_at:new Date(Date.now()-60000).toISOString()}).eq("user_id",ownerId)).error).toBeNull();
      expect(await runClaim(claim(ownerId,"deletion",crypto.randomUUID(),hash))).toBe("invalid_confirmation");
      const replacement="c".repeat(64);
      expect((await reserve(ownerId,replacement)).data).toBe("reserved");
      expect(await runClaim(claim(ownerId,"deletion",crypto.randomUUID(),replacement))).toBe("acquired");
      expect((await admin.auth.admin.deleteUser(ownerId)).error).toBeNull();
      const remaining=await admin.from(table).select("user_id").eq("user_id",ownerId);
      expect(remaining.error).toBeNull();expect(remaining.data).toEqual([]);
      expect(await runClaim(claim(ownerId,"checkout"))).toBe("missing_account");
    }finally{
      for(const id of ids){
        await admin.storage.from(bucket).remove([id+"/before.png",id+"/after.png",id+"/allowed.png"]);
        await admin.auth.admin.deleteUser(id);
      }
    }
  },90000);
});
