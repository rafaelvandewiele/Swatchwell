import {describe,it,expect,vi} from "vitest";
import {verifiedAccountToken,confirmedDeletionOwner,hasNonterminalSubscription} from "./account-action";

const id="account-a";
function mock(){
  const session={user:{id},access_token:"token-a"};
  const user={id,email_confirmed_at:"2026-01-01"};
  return {getSession:vi.fn(async()=>({data:{session},error:null as unknown})),getUser:vi.fn(async(_jwt?:string)=>({data:{user},error:null as unknown}))};
}
describe("account-bound mutations",()=>{
  it("verifies the captured token, not an implicit later token",async()=>{
    const auth=mock();
    expect(await verifiedAccountToken(auth,id)).toBe("token-a");
    expect(auth.getUser).toHaveBeenCalledWith("token-a");
    expect(auth.getSession).toHaveBeenCalledTimes(2);
  });
  it("rejects account switches before authentication",async()=>{
    const auth=mock();
    await expect(verifiedAccountToken(auth,"account-b")).rejects.toThrow("Account changed");
    expect(auth.getUser).not.toHaveBeenCalled();
  });
  it("rejects a mismatched verified account or missing email verification",async()=>{
    const auth=mock();
    auth.getUser.mockResolvedValueOnce({data:{user:{id:"account-b",email_confirmed_at:"2026-01-01"}},error:null});
    await expect(verifiedAccountToken(auth,id)).rejects.toThrow();
    auth.getUser.mockResolvedValueOnce({data:{user:{id,email_confirmed_at:""}},error:null});
    await expect(verifiedAccountToken(auth,id)).rejects.toThrow();
  });
  it("rejects a switch while authentication is in flight",async()=>{
    const auth=mock();
    auth.getSession.mockResolvedValueOnce({data:{session:{user:{id},access_token:"token-a"}},error:null});
    auth.getSession.mockResolvedValueOnce({data:{session:{user:{id:"account-b"},access_token:"token-b"}},error:null});
    await expect(verifiedAccountToken(auth,id)).rejects.toThrow();
  });
  it("rejects abandoned screens and errors",async()=>{
    const auth=mock();let current=true;
    auth.getUser.mockImplementationOnce(async()=>{current=false;return {data:{user:{id,email_confirmed_at:"2026-01-01"}},error:null};});
    await expect(verifiedAccountToken(auth,id,()=>current)).rejects.toThrow();
    auth.getSession.mockResolvedValueOnce({data:{session:{user:{id},access_token:"token-a"}},error:new Error("Unavailable")});
    await expect(verifiedAccountToken(auth,id)).rejects.toThrow();
  });
});
describe("deletion and subscription guards",()=>{
  const uuid="51a2f610-0044-4f3e-83c9-1c3833b8c43a";
  it("never infers the owner from a legacy or unsuccessful receipt",()=>{
    for(const result of [null,{success:true},{success:true,userId:"account-b"},{success:false,userId:uuid},{success:1,userId:uuid}])expect(confirmedDeletionOwner(result)).toBeNull();
    expect(confirmedDeletionOwner({success:true,userId:uuid})).toBe(uuid);
  });
  it("permits new checkout only for terminal subscription states",()=>{
    for(const state of ["active","trialing","past_due","unpaid","incomplete","paused","unknown",null,undefined])expect(hasNonterminalSubscription(state)).toBe(true);
    for(const state of ["canceled","incomplete_expired"])expect(hasNonterminalSubscription(state)).toBe(false);
  });
});
