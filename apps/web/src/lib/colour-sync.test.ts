import {describe,it,expect,vi,beforeEach} from 'vitest';
const sdk=vi.hoisted(()=>({getSession:vi.fn(),getUser:vi.fn(),from:vi.fn(),select:vi.fn(),eq:vi.fn(),is:vi.fn(),maybeSingle:vi.fn(),update:vi.fn(),insert:vi.fn()}));
vi.mock('./supabase',()=>({supabase:{auth:{getSession:sdk.getSession,getUser:sdk.getUser},from:sdk.from}}));
import {readWebColourSnapshot,saveWebColourChange,ColourSyncConflict,type ColourSnapshot} from './colour-sync';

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
describe('web colour profile conditional changes',()=>{
  it('captures the exact raw profile on the current account without creating a row',async()=>{
    sdk.maybeSingle.mockResolvedValueOnce({data:row({legacy:'value'}),error:null});
    await expect(readWebColourSnapshot(owner,()=>true)).resolves.toEqual(snapshot({legacy:'value'}));
    expect(sdk.insert).not.toHaveBeenCalled();expect(sdk.update).not.toHaveBeenCalled();
    sdk.maybeSingle.mockResolvedValueOnce({data:null,error:null});
    await expect(readWebColourSnapshot(owner,()=>true)).resolves.toEqual(snapshot(null,null));
  });
  it('updates only colour and revision with exact account, revision and JSONB filters',async()=>{
    sdk.maybeSingle.mockResolvedValueOnce({data:row(),error:null}).mockImplementationOnce(async()=>{
      const changes=sdk.update.mock.calls[0][0];
      return {data:row(changes.color_profile,changes.updated_at),error:null};
    });
    await expect(saveWebColourChange(owner,snapshot(),next,()=>true)).resolves.toMatchObject({value:next});
    expect(sdk.update.mock.calls[0][0]).toEqual({color_profile:next,updated_at:expect.any(String)});
    expect(sdk.eq).toHaveBeenCalledWith('user_id',owner);
    expect(sdk.eq).toHaveBeenCalledWith('updated_at',snapshot().revision);
    expect(sdk.eq).toHaveBeenCalledWith('color_profile',JSON.stringify(old));
    expect(sdk.insert).not.toHaveBeenCalled();
  });
  it('uses IS NULL for a missing profile and never falls back to update after an insert collision',async()=>{
    sdk.maybeSingle.mockResolvedValueOnce({data:row(null),error:null}).mockImplementationOnce(async()=>({data:row(next,sdk.update.mock.calls[0][0].updated_at),error:null}));
    await saveWebColourChange(owner,snapshot(null),next,()=>true);
    expect(sdk.is).toHaveBeenCalledWith('color_profile',null);
    sdk.update.mockClear();
    sdk.maybeSingle.mockResolvedValueOnce({data:null,error:null}).mockResolvedValueOnce({data:null,error:{code:'23505'}});
    await expect(saveWebColourChange(owner,snapshot(null,null),next,()=>true)).rejects.toBeInstanceOf(ColourSyncConflict);
    expect(sdk.insert).toHaveBeenCalledTimes(1);
    expect(sdk.update).not.toHaveBeenCalled();
  });
  it('stops before writing when the account scope changes during the read',async()=>{
    let current=true;
    sdk.maybeSingle.mockImplementationOnce(async()=>{current=false;return {data:row(),error:null};});
    await expect(saveWebColourChange(owner,snapshot(),next,()=>current)).rejects.toThrow('account changed');
    expect(sdk.update).not.toHaveBeenCalled();
    expect(sdk.insert).not.toHaveBeenCalled();
  });
});
