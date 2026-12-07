import {describe,it,expect,vi,beforeEach} from 'vitest';
const sdk=vi.hoisted(()=>({getSession:vi.fn(),getUser:vi.fn(),from:vi.fn(),select:vi.fn(),eq:vi.fn(),is:vi.fn(),maybeSingle:vi.fn(),update:vi.fn(),insert:vi.fn()}));
vi.mock('./supabase',()=>({supabase:{auth:{getSession:sdk.getSession,getUser:sdk.getUser},from:sdk.from}}));
import {readColourSnapshot,commitColourChange,saveNativeColourChange,ColourSyncConflict,type ColourSnapshot} from './native-colour-sync';

const owner='account-a';
const old={profile:{undertone:'warm',value:'light'},analysis:{season:'spring'}};
const next={profile:{undertone:'cool',value:'deep'},analysis:{season:'winter'}};
const snapshot=(value:unknown=old,revision:string|null='2026-12-01T10:00:00.123456+00:00'):ColourSnapshot=>({owner,value,revision});
const row=(value:unknown=old,revision='2026-12-01T10:00:00.123456+00:00')=>({user_id:owner,color_profile:value,updated_at:revision});
const user={id:owner,email_confirmed_at:'confirmed'};
beforeEach(()=>{
  vi.resetAllMocks();
  sdk.getSession.mockResolvedValue({data:{session:{user,access_token:'synthetic'}},error:null});
  sdk.getUser.mockResolvedValue({data:{user},error:null});
  const chain={select:sdk.select,eq:sdk.eq,is:sdk.is,maybeSingle:sdk.maybeSingle,update:sdk.update,insert:sdk.insert};
  for(const name of ['select','eq','is','update','insert'] as const)sdk[name].mockReturnValue(chain);
  sdk.from.mockReturnValue(chain);
});
describe('native colour profile conditional changes',()=>{
  it('detaches the exact raw value and rejects an unexpected owner or malformed revision',()=>{
    const input=row({profile:{value:'light'},legacy:true});
    const result=readColourSnapshot(owner,input);
    (input.color_profile as {legacy:boolean}).legacy=false;
    expect(result.value).toEqual({profile:{value:'light'},legacy:true});
    expect(()=>readColourSnapshot('account-b',input)).toThrow();
    expect(()=>readColourSnapshot(owner,row(old,'invalid'))).toThrow();
    expect(readColourSnapshot(owner,null)).toEqual(snapshot(null,null));
  });
  it('uses the latest revision if unrelated wardrobe data changed, while preserving the original profile comparison',async()=>{
    const latest=snapshot({analysis:{season:'spring'},profile:{value:'light',undertone:'warm'}},'2026-12-02T00:00:00Z');
    const write=vi.fn(async(_snapshot:ColourSnapshot,value:unknown,revision:string)=>snapshot(value,revision));
    const result=await commitColourChange({read:async()=>latest,write},snapshot(),next);
    expect(write).toHaveBeenCalledWith(latest,next,expect.any(String));
    expect(result.value).toEqual(next);
    expect(Date.parse(result.revision!)).toBeGreaterThan(Date.parse(latest.revision!));
  });
  it('rejects a newer colour profile or deleted row without writing',async()=>{
    const write=vi.fn();
    for(const latest of [snapshot(next),snapshot(null,null),{...snapshot(),owner:'account-b'}]){
      await expect(commitColourChange({read:async()=>latest,write},snapshot(),null)).rejects.toBeInstanceOf(ColourSyncConflict);
    }
    expect(write).not.toHaveBeenCalled();
  });
  it('allows a new row without a colour profile and rejects an existing newly created profile',async()=>{
    const latest=snapshot(null);
    const write=vi.fn(async(_snapshot:ColourSnapshot,value:unknown,revision:string)=>snapshot(value,revision));
    await expect(commitColourChange({read:async()=>latest,write},snapshot(null,null),next)).resolves.toMatchObject({value:next});
    await expect(commitColourChange({read:async()=>snapshot(),write},snapshot(null,null),next)).rejects.toBeInstanceOf(ColourSyncConflict);
    expect(write).toHaveBeenCalledTimes(1);
  });
  it('does not retry a rejected compare-and-swap or a lost response',async()=>{
    const write=vi.fn().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
    const store={read:async()=>snapshot(),write};
    await expect(commitColourChange(store,snapshot(),next)).rejects.toBeInstanceOf(ColourSyncConflict);
    expect(write).toHaveBeenCalledTimes(1);
    await expect(commitColourChange(store,snapshot(),next)).rejects.toThrow('offline');
    expect(write).toHaveBeenCalledTimes(2);
  });
  it('rejects a mismatched write confirmation and skips an identical no-op',async()=>{
    const write=vi.fn(async(_snapshot:ColourSnapshot,_value:unknown,revision:string)=>snapshot(old,revision));
    await expect(commitColourChange({read:async()=>snapshot(),write},snapshot(),next)).rejects.toThrow('confirmed');
    await expect(commitColourChange({read:async()=>snapshot(),write},snapshot(),old)).resolves.toMatchObject({value:old});
    expect(write).toHaveBeenCalledTimes(1);
  });
  it('updates only colour and revision with exact account, revision and JSONB filters',async()=>{
    sdk.maybeSingle.mockResolvedValueOnce({data:row(),error:null}).mockImplementationOnce(async()=>{
      const changes=sdk.update.mock.calls[0][0];
      return {data:row(changes.color_profile,changes.updated_at),error:null};
    });
    await expect(saveNativeColourChange(owner,snapshot(),next,()=>true)).resolves.toMatchObject({value:next});
    expect(sdk.update.mock.calls[0][0]).toEqual({color_profile:next,updated_at:expect.any(String)});
    expect(sdk.eq).toHaveBeenCalledWith('user_id',owner);
    expect(sdk.eq).toHaveBeenCalledWith('updated_at',snapshot().revision);
    expect(sdk.eq).toHaveBeenCalledWith('color_profile',JSON.stringify(old));
    expect(sdk.insert).not.toHaveBeenCalled();
  });
  it('uses IS NULL for a missing profile and never falls back to update after an insert collision',async()=>{
    sdk.maybeSingle.mockResolvedValueOnce({data:row(null),error:null}).mockImplementationOnce(async()=>({data:row(next,sdk.update.mock.calls[0][0].updated_at),error:null}));
    await saveNativeColourChange(owner,snapshot(null),next,()=>true);
    expect(sdk.is).toHaveBeenCalledWith('color_profile',null);
    sdk.update.mockClear();
    sdk.maybeSingle.mockResolvedValueOnce({data:null,error:null}).mockResolvedValueOnce({data:null,error:{code:'23505'}});
    await expect(saveNativeColourChange(owner,snapshot(null,null),next,()=>true)).rejects.toBeInstanceOf(ColourSyncConflict);
    expect(sdk.insert).toHaveBeenCalledTimes(1);
    expect(sdk.update).not.toHaveBeenCalled();
  });
  it('stops before writing when the account scope changes during the read',async()=>{
    let current=true;
    sdk.maybeSingle.mockImplementationOnce(async()=>{current=false;return {data:row(),error:null};});
    await expect(saveNativeColourChange(owner,snapshot(),next,()=>current)).rejects.toThrow('account changed');
    expect(sdk.update).not.toHaveBeenCalled();
    expect(sdk.insert).not.toHaveBeenCalled();
  });
});
