import {beforeEach,describe,expect,it,vi} from 'vitest';
const fake=vi.hoisted(()=>({getSession:vi.fn(),getUser:vi.fn(),scoped:vi.fn()}));
vi.mock('./supabase',()=>({supabase:{auth:{getSession:fake.getSession,getUser:fake.getUser}},nativeAccountDataClient:fake.scoped}));
import {requireNativePremiumData,loadNativePremiumPhotos} from './native-premium-data';
import {verifyNativePremium,requireNativePremium} from './native-premium';
const owner='account-a';
const current=()=>true;
const session=(id=owner)=>({data:{session:{user:{id},access_token:'token-'+id}},error:null});
const user=(id=owner)=>({data:{user:{id,email_confirmed_at:'2026-12-01T00:00:00Z'}},error:null});
function fixture(){
 const profile={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:{role:'user',is_premium:true},error:null})};
 const sign=vi.fn();
 const client={from:vi.fn(()=>profile),storage:{from:vi.fn(()=>({createSignedUrls:sign}))}};
 fake.scoped.mockReturnValue(client);
 return {profile,client,sign};
}
beforeEach(()=>{
 vi.resetAllMocks();fake.getSession.mockResolvedValue(session());fake.getUser.mockResolvedValue(user());
});
describe('verified native Premium data',()=>{
 it('pins the exact verified account token rather than using a mutable session for Data API calls',async()=>{
   const f=fixture();
   expect(await requireNativePremiumData(owner,current)).toEqual({client:f.client});
   expect(fake.scoped).toHaveBeenCalledExactlyOnceWith('token-'+owner);
   expect(fake.getUser.mock.calls).toEqual([['token-'+owner],['token-'+owner]]);
   expect(f.client.from).toHaveBeenCalledExactlyOnceWith('profiles');
   expect(f.profile.eq).toHaveBeenCalledExactlyOnceWith('id',owner);
 });
 it('rejects wrong or unverified identity, revoked Premium and a switch during a profile read',async()=>{
   const f=fixture();
   fake.getUser.mockResolvedValueOnce(user('account-b'));
   await expect(requireNativePremiumData(owner,current)).rejects.toThrow();
   expect(fake.scoped).not.toHaveBeenCalled();
   fake.getUser.mockResolvedValueOnce({data:{user:{id:owner,email_confirmed_at:null}},error:null});
   await expect(requireNativePremiumData(owner,current)).rejects.toThrow();
   expect(fake.scoped).not.toHaveBeenCalled();
   f.profile.maybeSingle.mockResolvedValueOnce({data:{role:'user',is_premium:false},error:null});
   await expect(requireNativePremiumData(owner,current)).rejects.toThrow('Premium access');
   f.profile.maybeSingle.mockImplementationOnce(async()=>{fake.getSession.mockResolvedValue(session('account-b'));return {data:{role:'user',is_premium:true},error:null};});
   await expect(requireNativePremiumData(owner,current)).rejects.toThrow();
 });
 it('uses only owner-scoped photo paths, ignores unexpected response paths and rejects stale results',async()=>{
   const f=fixture(),client=f.client as unknown as Parameters<typeof loadNativePremiumPhotos>[0];
   f.sign.mockResolvedValue({data:[{path:owner+'/one',signedUrl:'owned-signed-photo'},{path:'account-b/one',signedUrl:'foreign'},{path:owner+'/unexpected',signedUrl:'unexpected'}],error:null});
   const items=[{id:'one',imageKey:'account-b/one'},{id:'../foreign',imageKey:'x'}];
   expect(await loadNativePremiumPhotos(client,owner,items,current)).toEqual({one:'owned-signed-photo'});
   expect(f.sign).toHaveBeenCalledExactlyOnceWith([owner+'/one'],3600);
   let active=true;f.sign.mockImplementationOnce(async()=>{active=false;return {data:[],error:null};});
   await expect(loadNativePremiumPhotos(client,owner,items,()=>active)).rejects.toThrow('Account changed');
 });
 it('keeps the normal auth session separate from scoped data access and supports verified Free users',async()=>{
   const f=fixture();
   f.profile.maybeSingle.mockResolvedValue({data:{role:'user',is_premium:false},error:null});
   const result=await verifyNativePremium(owner,current);
   expect(result.accountId).toBe(owner);
   expect(result.token).toBe('token-'+owner);
   expect(result.plan).toEqual({role:'user',premium:false});
   expect(result.client).toBe(f.client);
   expect(result.auth.getSession).toBe(fake.getSession);
   expect(fake.scoped).toHaveBeenCalledExactlyOnceWith('token-'+owner);
   await expect(requireNativePremium(owner,current)).rejects.toThrow('Premium access');
 });
 it('never obtains a scoped client for an abandoned screen or anonymous identity',async()=>{
   fixture();
   await expect(verifyNativePremium(owner,()=>false)).rejects.toThrow('Account changed');
   expect(fake.getSession).not.toHaveBeenCalled();
   fake.getUser.mockResolvedValueOnce({data:{user:{id:owner,email_confirmed_at:'confirmed',is_anonymous:true}},error:null});
   await expect(verifyNativePremium(owner,current)).rejects.toThrow('Account changed');
   expect(fake.scoped).not.toHaveBeenCalled();
 });
});
