import {beforeEach,describe,expect,it,vi} from 'vitest';
import {normalizeProfileInput,presetInput,type StyleProfile} from '@swatchwell/outfit-engine';
vi.mock('./native-premium',()=>({requireNativePremium:vi.fn()}));
import {requireNativePremium} from './native-premium';
import {deleteNativeProfile,loadNativeProfiles,saveNativeProfile} from './native-profile-store';

type Result={data:unknown;error:Error|null;count?:number|null};
const verify=vi.mocked(requireNativePremium);
const accountId='account-a';
const profile:StyleProfile={...presetInput('smart','Work',true),id:'profile-a',user_id:accountId,revision:0,
  preferred_colours:['#20334a'],excluded_item_ids:['removed-piece']};
const current=()=>true;

function clientFixture(){
  const results:{profiles:Result;wardrobe:Result;saved:Result;deleted:Result}={
    profiles:{data:[profile],error:null,count:1},
    wardrobe:{data:{user_id:accountId,wardrobe:[{id:'piece',name:'Oxford',category:'Shirts',color:'#ffffff'}]},error:null},
    saved:{data:{...profile,revision:1},error:null},deleted:{data:{id:profile.id,user_id:accountId,revision:0},error:null},
  };
  const profiles={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
    order:vi.fn(async()=>results.profiles),delete:vi.fn().mockReturnThis(),single:vi.fn(async()=>results.deleted)};
  const wardrobe={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>results.wardrobe)};
  const rpcSingle=vi.fn(async()=>results.saved);
  const client={
    from:vi.fn((table:string)=>{
      if(table==='user_style_profiles')return profiles;
      if(table==='user_style_data')return wardrobe;
      throw new Error('Unexpected table');
    }),
    rpc:vi.fn(()=>({single:rpcSingle})),
  };
  const verified={client,accountId,plan:{role:'user',premium:true},token:'test-token'} as unknown as Awaited<ReturnType<typeof requireNativePremium>>;
  verify.mockResolvedValue(verified);
  return {client,profiles,wardrobe,rpcSingle,results,verified};
}

beforeEach(()=>vi.resetAllMocks());

describe('native profile account boundary',()=>{
  it('loads only the requested account and verifies access again before exposing a snapshot',async()=>{
    const fixture=clientFixture();
    const result=await loadNativeProfiles(accountId,current);
    expect(result.profiles).toEqual([profile]);
    expect(result.wardrobe[0].item).toMatchObject({id:'piece',category:'shirt',color:'#ffffff'});
    expect(fixture.profiles.select).toHaveBeenCalledWith(expect.stringContaining('is_default'),{count:'exact'});
    expect(fixture.profiles.eq).toHaveBeenCalledWith('user_id',accountId);
    expect(fixture.wardrobe.eq).toHaveBeenCalledWith('user_id',accountId);
    expect(verify.mock.calls).toEqual([[accountId,expect.any(Function)],[accountId,expect.any(Function)]]);
  });
  it('fails the whole resource on a failed or foreign wardrobe and does not invent an empty collection',async()=>{
    const fixture=clientFixture();
    for(const data of [undefined,{}, {user_id:'other',wardrobe:[]},{user_id:accountId,wardrobe:null}]){
      fixture.results.wardrobe={data,error:null};
      await expect(loadNativeProfiles(accountId,current)).rejects.toThrow();
    }
    fixture.results.wardrobe={data:null,error:new Error('Read failed')};
    await expect(loadNativeProfiles(accountId,current)).rejects.toThrow('Read failed');
    fixture.results.wardrobe={data:null,error:null};
    expect((await loadNativeProfiles(accountId,current)).wardrobe).toEqual([]);
  });
  it('does not expose malformed, foreign or failed profile results',async()=>{
    const fixture=clientFixture();
    for(const data of [null,[{...profile,user_id:'other'}],[{...profile,name:' '}]]){
      fixture.results.profiles={data,error:null};
      await expect(loadNativeProfiles(accountId,current)).rejects.toThrow();
    }
    fixture.results.profiles={data:null,error:new Error('Profile query failed')};
    await expect(loadNativeProfiles(accountId,current)).rejects.toThrow('Profile query failed');
  });
  it('rejects a row-limited profile response rather than silently dropping preferences',async()=>{
    const fixture=clientFixture();
    fixture.results.profiles={data:[profile],error:null,count:2};
    await expect(loadNativeProfiles(accountId,current)).rejects.toThrow('complete style profiles');
  });
  it('does not query or mutate after an access failure or an account change during verification',async()=>{
    const fixture=clientFixture();
    const actions=[loadNativeProfiles.bind(null,accountId),
      saveNativeProfile.bind(null,accountId,profile,profile,profile.id),deleteNativeProfile.bind(null,accountId,profile)];
    for(const action of actions){
      verify.mockRejectedValueOnce(new Error('Premium access unavailable.'));
      await expect(action(current)).rejects.toThrow('Premium access unavailable');
      let active=true;
      verify.mockImplementationOnce(async()=>{active=false;return fixture.verified;});
      await expect(action(()=>active)).rejects.toThrow('Account changed');
    }
    expect(fixture.client.from).not.toHaveBeenCalled();
    expect(fixture.client.rpc).not.toHaveBeenCalled();
  });
  it('rejects late read results and a revoked final verification',async()=>{
    const fixture=clientFixture();
    let active=true;
    fixture.profiles.order.mockImplementationOnce(async()=>{active=false;return fixture.results.profiles;});
    await expect(loadNativeProfiles(accountId,()=>active)).rejects.toThrow('Account changed');
    verify.mockResolvedValueOnce(fixture.verified).mockRejectedValueOnce(new Error('Revoked'));
    await expect(loadNativeProfiles(accountId,current)).rejects.toThrow('Revoked');
  });
  it('uses the account-bound transaction with normalized values and preserves every exclusion',async()=>{
    const fixture=clientFixture();
    const draft={...profile,name:'  Work  ',preferred_colours:['#FFF','#ffffff'],
      excluded_item_ids:['removed-piece','current-piece']};
    fixture.results.saved={data:{...profile,...normalizeProfileInput(draft)},error:null};
    const saved=await saveNativeProfile(accountId,draft,null,null,current);
    expect(saved.name).toBe('Work');
    expect(fixture.client.rpc).toHaveBeenCalledExactlyOnceWith('save_my_style_profile_checked',{
      p_account_id:accountId,p_id:null,p_expected_revision:null,p_expected_default_id:null,p_name:'Work',p_is_default:true,
      p_preferred_categories:profile.preferred_categories,p_preferred_colours:['#ffffff'],
      p_formality:'smart',p_excluded_item_ids:['removed-piece','current-piece'],
    });
    expect(fixture.client.from).not.toHaveBeenCalled();
  });
  it('never sends invalid input or an already invalidated action',async()=>{
    const fixture=clientFixture();
    await expect(saveNativeProfile(accountId,{...profile,name:' '},null,null,current)).rejects.toThrow('Invalid style profile');
    await expect(saveNativeProfile(accountId,profile,{...profile,id:''},null,current)).rejects.toThrow();
    await expect(deleteNativeProfile(accountId,{...profile,id:''},current)).rejects.toThrow();
    await expect(loadNativeProfiles(accountId,()=>false)).rejects.toThrow('Account changed');
    await expect(saveNativeProfile(accountId,profile,null,null,()=>false)).rejects.toThrow('Account changed');
    await expect(deleteNativeProfile(accountId,profile,()=>false)).rejects.toThrow('Account changed');
    expect(verify).not.toHaveBeenCalled();
    expect(fixture.client.rpc).not.toHaveBeenCalled();
    expect(fixture.client.from).not.toHaveBeenCalled();
  });
  it('rejects mismatched save acknowledgements and late responses without replaying the write',async()=>{
    const fixture=clientFixture();
    fixture.results.saved={data:{...profile,id:'different'},error:null};
    await expect(saveNativeProfile(accountId,profile,profile,profile.id,current)).rejects.toThrow('could not be confirmed');
    expect(fixture.client.rpc).toHaveBeenCalledTimes(1);
    fixture.results.saved={data:{...profile,revision:1},error:null};
    let active=true;
    fixture.rpcSingle.mockImplementationOnce(async()=>{active=false;return fixture.results.saved;});
    await expect(saveNativeProfile(accountId,profile,profile,profile.id,()=>active)).rejects.toThrow('Account changed');
    fixture.rpcSingle.mockRejectedValueOnce(new Error('Network failed after commit'));
    await expect(saveNativeProfile(accountId,profile,profile,profile.id,current)).rejects.toThrow('Network failed after commit');
    expect(fixture.client.rpc).toHaveBeenCalledTimes(3);
  });
  it('deletes only the requested owner and profile and requires that exact returned row',async()=>{
    const fixture=clientFixture();
    await deleteNativeProfile(accountId,profile,current);
    expect(fixture.profiles.delete).toHaveBeenCalledTimes(1);
    expect(fixture.profiles.eq.mock.calls).toEqual([['user_id',accountId],['id',profile.id],['revision',0]]);
    expect(fixture.profiles.select).toHaveBeenCalledWith('id,user_id,revision');
    for(const data of [null,{id:'different',user_id:accountId},{id:profile.id,user_id:'other'}]){
      fixture.results.deleted={data,error:null};
      await expect(deleteNativeProfile(accountId,profile,current)).rejects.toThrow('could not be confirmed');
    }
    expect(fixture.profiles.delete).toHaveBeenCalledTimes(4);
  });
  it('requires an exact version before writing and rejects a mismatched acknowledged revision',async()=>{
    const fixture=clientFixture();
    await expect(saveNativeProfile(accountId,profile,{...profile,revision:undefined},profile.id,current)).rejects.toThrow('revision unavailable');
    await expect(deleteNativeProfile(accountId,{...profile,revision:undefined},current)).rejects.toThrow('revision unavailable');
    expect(fixture.client.rpc).not.toHaveBeenCalled();
    fixture.results.saved={data:{...profile,revision:2},error:null};
    await expect(saveNativeProfile(accountId,profile,profile,profile.id,current)).rejects.toThrow('revision could not be confirmed');
    expect(fixture.client.rpc).toHaveBeenCalledExactlyOnceWith('save_my_style_profile_checked',expect.objectContaining({p_id:profile.id,p_expected_revision:0,p_expected_default_id:profile.id}));
  });
  it('rejects late or failed delete responses without retrying',async()=>{
    const fixture=clientFixture();
    let active=true;
    fixture.profiles.single.mockImplementationOnce(async()=>{active=false;return fixture.results.deleted;});
    await expect(deleteNativeProfile(accountId,profile,()=>active)).rejects.toThrow('Account changed');
    fixture.results.deleted={data:null,error:new Error('Delete not confirmed')};
    await expect(deleteNativeProfile(accountId,profile,current)).rejects.toThrow('Delete not confirmed');
    expect(fixture.profiles.delete).toHaveBeenCalledTimes(2);
  });
  it('does not confirm a saved or deleted profile after the account loses access',async()=>{
    const fixture=clientFixture();
    verify.mockResolvedValueOnce(fixture.verified).mockRejectedValueOnce(new Error('Revoked after write'));
    await expect(saveNativeProfile(accountId,profile,profile,profile.id,current)).rejects.toThrow('Revoked after write');
    expect(fixture.client.rpc).toHaveBeenCalledTimes(1);
    verify.mockResolvedValueOnce(fixture.verified).mockRejectedValueOnce(new Error('Revoked after delete'));
    await expect(deleteNativeProfile(accountId,profile,current)).rejects.toThrow('Revoked after delete');
    expect(fixture.profiles.delete).toHaveBeenCalledTimes(1);
  });
});
