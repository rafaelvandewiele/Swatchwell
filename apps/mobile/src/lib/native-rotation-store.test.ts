import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
vi.mock('./native-premium',()=>({requireNativePremium:vi.fn()}));
vi.mock('./native-premium-data',()=>({loadNativePremiumPhotos:vi.fn()}));
import {requireNativePremium} from './native-premium';
import {loadNativePremiumPhotos} from './native-premium-data';
import {normalizeNativeWardrobe} from './native-style-data';
import {readNativeGarmentStatus,readNativeRotationSetting,type NativeRotationSnapshot} from './native-rotation-model';
import {loadNativeRotation,loadNativeRotationData,saveNativeGarmentStatus,saveNativeRepeatDays} from './native-rotation-store';
import {loadNativeOutfitWear} from './native-wear-store';

type Result={data:unknown;error:Error|null;count?:number|null};
const verify=vi.mocked(requireNativePremium),photos=vi.mocked(loadNativePremiumPhotos);
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(900),stamp='2026-12-07T12:00:00.123456+00:00',savedStamp='2026-12-07T14:00:00.000Z';
const current=()=>true;
const rawWardrobe=[{id:'shirt',name:'Oxford',category:'Shirts',color:'#ffffff',imageKey:'shirt-photo'},
  {id:'shoes',name:'Shoes',category:'Shoes',color:'#000000'}];
const row=(n=1)=>({id:id(n),user_id:owner,item_id:n===1?'shirt':'orphan-'+n,status:'laundry',updated_at:stamp});
const setting=()=>({user_id:owner,repeat_days:7,updated_at:stamp});
const snapshot=():NativeRotationSnapshot=>({accountId:owner,statuses:[readNativeGarmentStatus(row(),owner)],
  setting:readNativeRotationSetting(setting(),owner),repeatDays:7,wardrobe:normalizeNativeWardrobe(rawWardrobe),photos:{}});

function fixture(){
  const results:{pages:Result[];setting:Result;style:Result;statusSaved:Result|null;settingSaved:Result|null;lookup:Result}={
    pages:[{data:[row(),row(2)],count:2,error:null}],setting:{data:setting(),error:null},
    style:{data:{user_id:owner,wardrobe:rawWardrobe},error:null},statusSaved:null,settingSaved:null,lookup:{data:null,error:null},
  };
  let statusPayload:Record<string,unknown>={},settingPayload:Record<string,unknown>={},deleting=false;
  const statuses={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),gt:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),
    limit:vi.fn(async()=>results.pages.shift()??{data:[],count:0,error:null}),
    insert:vi.fn(function(value:Record<string,unknown>){statusPayload=value;deleting=false;return statuses;}),
    update:vi.fn(function(value:Record<string,unknown>){statusPayload=value;deleting=false;return statuses;}),
    delete:vi.fn(function(){deleting=true;return statuses;}),
    single:vi.fn(async()=>results.statusSaved??{data:deleting?row():{...row(),...statusPayload},error:null}),
    maybeSingle:vi.fn(async()=>results.lookup),
  };
  const settings={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
    maybeSingle:vi.fn(async()=>results.setting),
    insert:vi.fn(function(value:Record<string,unknown>){settingPayload=value;return settings;}),
    update:vi.fn(function(value:Record<string,unknown>){settingPayload=value;return settings;}),
    single:vi.fn(async()=>results.settingSaved??{data:{...setting(),...settingPayload},error:null}),
  };
  const style={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>results.style)};
  const session={user:{id:owner,email_confirmed_at:'confirmed'},access_token:'owner-token'};
  const client={auth:{getSession:vi.fn(async()=>({data:{session},error:null}))},
    from:vi.fn((table:string)=>{
      if(table==='user_garment_statuses')return statuses;
      if(table==='user_outfit_rotation_settings')return settings;
      if(table==='user_style_data')return style;
      throw new Error('Unexpected table '+table);
    }),functions:{invoke:vi.fn()},
  };
  const verified={client,auth:client.auth,accountId:owner,plan:{role:'user',premium:true},token:'pinned-owner-token'} as unknown as Awaited<ReturnType<typeof requireNativePremium>>;
  verify.mockResolvedValue(verified);photos.mockResolvedValue({shirt:'signed-shirt-photo'});
  return {results,statuses,settings,style,client,verified,session};
}
beforeEach(()=>{vi.resetAllMocks();vi.spyOn(Date,'now').mockReturnValue(Date.parse(savedStamp));});
afterEach(()=>vi.restoreAllMocks());

describe('native rotation complete reads',()=>{
  it('loads exact-owner rows, retains orphans and signs only current owned photos',async()=>{
    const source=fixture();
    const loaded=await loadNativeRotation(owner,current);
    expect(loaded).toMatchObject({accountId:owner,repeatDays:7,photos:{shirt:'signed-shirt-photo'}});
    expect(loaded.statuses.map(value=>value.itemId)).toEqual(['shirt','orphan-2']);
    expect(source.statuses.select).toHaveBeenCalledWith('id,user_id,item_id,status,updated_at',{count:'exact'});
    expect(source.statuses.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(source.settings.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(source.style.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(photos).toHaveBeenCalledExactlyOnceWith(source.client,owner,[{id:'shirt',imageKey:'shirt-photo'},{id:'shoes',imageKey:''}],expect.any(Function));
    expect(verify.mock.calls).toEqual([[owner,expect.any(Function)],[owner,expect.any(Function)]]);
    expect(source.statuses.update).not.toHaveBeenCalled();expect(source.statuses.delete).not.toHaveBeenCalled();
  });
  it('provides a narrow separately verified preference loader without wardrobe or photo work',async()=>{
    const source=fixture();source.results.setting={data:null,error:null};
    const loaded=await loadNativeRotationData(source.verified,owner,current);
    expect(loaded).toMatchObject({accountId:owner,setting:null,repeatDays:7});
    expect(source.client.from.mock.calls.map(call=>call[0]).sort()).toEqual(['user_garment_statuses','user_outfit_rotation_settings']);
    expect(verify).not.toHaveBeenCalled();expect(photos).not.toHaveBeenCalled();
  });
  it('paginates all statuses by stable UUID and exact remaining counts',async()=>{
    const source=fixture();
    source.results.pages=[{data:Array.from({length:100},(_,i)=>row(i+1)),count:102,error:null},{data:[row(101),row(102)],count:2,error:null}];
    expect((await loadNativeRotationData(source.verified,owner,current)).statuses).toHaveLength(102);
    expect(source.statuses.gt).toHaveBeenCalledExactlyOnceWith('id',id(100));
    expect(source.statuses.limit.mock.calls).toEqual([[100],[100]]);
  });
  it('rejects truncated or shifting pages, duplicated item references and malformed settings',async()=>{
    for(const pages of [
      [{data:[row()],count:2,error:null}],
      [{data:[row(),{...row(2),item_id:'shirt'}],count:2,error:null}],
      [{data:Array.from({length:100},(_,i)=>row(i+1)),count:102,error:null},{data:[row(101)],count:1,error:null}],
      [{data:[{...row(),user_id:id(901)}],count:1,error:null}],
      [{data:null,count:null,error:new Error('Read failed')}],
    ]){
      const source=fixture();source.results.pages=pages;
      await expect(loadNativeRotationData(source.verified,owner,current)).rejects.toThrow();
    }
    for(const data of [undefined,{...setting(),repeat_days:99},{...setting(),user_id:id(901)}]){
      const source=fixture();source.results.setting={data,error:null};
      await expect(loadNativeRotation(owner,current)).rejects.toThrow();
    }
    expect(photos).not.toHaveBeenCalled();
  });
  it('keeps confirmed missing wardrobe empty but does not hide a foreign, malformed or failed wardrobe read',async()=>{
    for(const data of [undefined,{user_id:id(901),wardrobe:[]},{user_id:owner,wardrobe:null}]){
      const source=fixture();source.results.style={data,error:null};
      await expect(loadNativeRotation(owner,current)).rejects.toThrow('wardrobe');
    }
    const source=fixture();source.results.style={data:null,error:null};
    expect((await loadNativeRotation(owner,current)).wardrobe).toEqual([]);
    source.results.pages=[{data:[],count:0,error:null}];source.results.style={data:null,error:new Error('Wardrobe unavailable')};
    await expect(loadNativeRotation(owner,current)).rejects.toThrow('Wardrobe unavailable');
  });
  it('stops foreign/unconfirmed sessions and late page/photo results, and refuses final Premium loss',async()=>{
    let source=fixture();source.session.user.id=id(901);
    await expect(loadNativeRotationData(source.verified,owner,current)).rejects.toThrow('Account changed');
    expect(source.client.from).not.toHaveBeenCalled();
    source=fixture();source.session.user.email_confirmed_at='';
    await expect(loadNativeRotationData(source.verified,owner,current)).rejects.toThrow('Account changed');
    source=fixture();let active=true;
    source.statuses.limit.mockImplementationOnce(async()=>{active=false;return {data:[row()],count:1,error:null};});
    await expect(loadNativeRotation(owner,()=>active)).rejects.toThrow('Account changed');
    source=fixture();active=true;photos.mockImplementationOnce(async()=>{active=false;return {};});
    await expect(loadNativeRotation(owner,()=>active)).rejects.toThrow('Account changed');
    source=fixture();verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Revoked'));
    await expect(loadNativeRotation(owner,current)).rejects.toThrow('Revoked');
  });
});

describe('native rotation guarded writes',()=>{
  it('updates the exact complete status baseline, including its value when a web timestamp is unchanged',async()=>{
    const source=fixture(),original=snapshot(),before=structuredClone(original);
    await saveNativeGarmentStatus(owner,original,'shirt','repair',current);
    expect(source.statuses.update).toHaveBeenCalledExactlyOnceWith({status:'repair',updated_at:savedStamp});
    expect(source.statuses.eq.mock.calls).toEqual([['user_id',owner],['id',id(1)],['item_id','shirt'],['status','laundry'],['updated_at',stamp]]);
    expect(source.style.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(source.statuses.insert).not.toHaveBeenCalled();expect(source.statuses.delete).not.toHaveBeenCalled();
    expect(verify.mock.calls).toEqual([[owner,expect.any(Function)],[owner,expect.any(Function)]]);expect(original).toEqual(before);
  });
  it('inserts a missing status without an upsert and propagates competing inserts without replay',async()=>{
    const source=fixture(),original={...snapshot(),statuses:[]};
    await saveNativeGarmentStatus(owner,original,'shirt','laundry',current);
    expect(source.statuses.insert).toHaveBeenCalledExactlyOnceWith({user_id:owner,item_id:'shirt',status:'laundry',updated_at:savedStamp});
    expect(source.statuses.update).not.toHaveBeenCalled();
    source.results.statusSaved={data:null,error:new Error('Duplicate status')};
    await expect(saveNativeGarmentStatus(owner,original,'shirt','repair',current)).rejects.toThrow('Duplicate status');
    expect(source.statuses.insert).toHaveBeenCalledTimes(2);
  });
  it('returns to available only by deleting the exact displayed row and validating the deleted record',async()=>{
    const source=fixture();
    await saveNativeGarmentStatus(owner,snapshot(),'shirt','available',current);
    expect(source.statuses.delete).toHaveBeenCalledTimes(1);
    expect(source.statuses.eq.mock.calls).toEqual([['user_id',owner],['id',id(1)],['item_id','shirt'],['status','laundry'],['updated_at',stamp]]);
    source.results.statusSaved={data:{...row(),status:'repair'},error:null};
    await expect(saveNativeGarmentStatus(owner,snapshot(),'shirt','available',current)).rejects.toThrow('confirmed');
  });
  it('never deletes an unseen row when a missing status is already available',async()=>{
    const source=fixture(),original={...snapshot(),statuses:[]};
    await saveNativeGarmentStatus(owner,original,'shirt','available',current);
    expect(source.statuses.delete).not.toHaveBeenCalled();expect(source.statuses.insert).not.toHaveBeenCalled();
    source.results.lookup={data:row(),error:null};
    await expect(saveNativeGarmentStatus(owner,original,'shirt','available',current)).rejects.toThrow('changed');
    expect(source.statuses.delete).not.toHaveBeenCalled();
  });
  it('updates settings by both the captured timestamp and repeat value; inserts only when absent',async()=>{
    const source=fixture();
    await saveNativeRepeatDays(owner,snapshot(),14,current);
    expect(source.settings.update).toHaveBeenCalledExactlyOnceWith({repeat_days:14,updated_at:savedStamp});
    expect(source.settings.eq.mock.calls).toEqual([['user_id',owner],['repeat_days',7],['updated_at',stamp]]);
    expect(source.client.from).not.toHaveBeenCalledWith('user_style_data');
    await saveNativeRepeatDays(owner,{...snapshot(),setting:null},0,current);
    expect(source.settings.insert).toHaveBeenCalledExactlyOnceWith({user_id:owner,repeat_days:0,updated_at:savedStamp});
  });
  it('rejects absent targets and foreign or malformed baselines before making requests',async()=>{
    const source=fixture();
    await expect(saveNativeGarmentStatus(owner,snapshot(),'removed','repair',current)).rejects.toThrow();
    await expect(saveNativeGarmentStatus(owner,{...snapshot(),accountId:id(901)},'shirt','repair',current)).rejects.toThrow();
    await expect(saveNativeRepeatDays(owner,snapshot(),99 as never,current)).rejects.toThrow();
    await expect(saveNativeRepeatDays(owner,{...snapshot(),repeatDays:30},14,current)).rejects.toThrow();
    await expect(saveNativeRepeatDays(owner,snapshot(),14,()=>false)).rejects.toThrow('Account changed');
    expect(verify).not.toHaveBeenCalled();expect(source.client.from).not.toHaveBeenCalled();
  });
  it('requires the selected garment to remain in a fresh exact-owner wardrobe',async()=>{
    for(const data of [null,{user_id:owner,wardrobe:[]},{user_id:id(901),wardrobe:rawWardrobe}]){
      const source=fixture();source.results.style={data,error:null};
      await expect(saveNativeGarmentStatus(owner,snapshot(),'shirt','repair',current)).rejects.toThrow();
      expect(source.statuses.update).not.toHaveBeenCalled();expect(source.statuses.delete).not.toHaveBeenCalled();
    }
  });
  it('rejects missing or mismatched acknowledgments and never retries a write',async()=>{
    for(const data of [null,{...row(),status:'laundry',updated_at:savedStamp},{...row(),status:'repair'},
      {...row(),id:id(2),status:'repair',updated_at:savedStamp},{...row(),user_id:id(901),status:'repair',updated_at:savedStamp}]){
      const source=fixture();source.results.statusSaved={data,error:null};
      await expect(saveNativeGarmentStatus(owner,snapshot(),'shirt','repair',current)).rejects.toThrow();
      expect(source.statuses.update).toHaveBeenCalledTimes(1);
    }
    for(const data of [null,{...setting(),repeat_days:7,updated_at:savedStamp},{...setting(),repeat_days:14},
      {...setting(),user_id:id(901),repeat_days:14,updated_at:savedStamp}]){
      const source=fixture();source.results.settingSaved={data,error:null};
      await expect(saveNativeRepeatDays(owner,snapshot(),14,current)).rejects.toThrow();
      expect(source.settings.update).toHaveBeenCalledTimes(1);
    }
  });
  it('fails closed on access/session changes before dispatch and after possible commitment',async()=>{
    let source=fixture();verify.mockRejectedValueOnce(new Error('Revoked'));
    await expect(saveNativeRepeatDays(owner,snapshot(),14,current)).rejects.toThrow('Revoked');
    expect(source.settings.update).not.toHaveBeenCalled();
    source=fixture();source.session.user.id=id(901);
    await expect(saveNativeGarmentStatus(owner,snapshot(),'shirt','repair',current)).rejects.toThrow('Account changed');
    expect(source.statuses.update).not.toHaveBeenCalled();
    source=fixture();let active=true;
    source.settings.single.mockImplementationOnce(async()=>{active=false;return {data:{...setting(),repeat_days:14,updated_at:savedStamp},error:null};});
    await expect(saveNativeRepeatDays(owner,snapshot(),14,()=>active)).rejects.toThrow('Account changed');
    source=fixture();verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Revoked after write'));
    await expect(saveNativeRepeatDays(owner,snapshot(),14,current)).rejects.toThrow('Revoked after write');
    expect(source.settings.update).toHaveBeenCalledTimes(1);
  });
});

describe('narrow outfit wear loading for generation',()=>{
  const outfit={id:id(1),item_ids:['shirt'],outfit_name:null,worn_on:'2026-12-01',created_at:'2026-12-01T12:00:00Z'};
  it('reads only outfit pages and a final matching revision with a pinned exact-owner bearer token',async()=>{
    const source=fixture();
    source.client.functions.invoke.mockResolvedValueOnce({data:{status:'ok',revision:4,rows:[outfit],nextAfterId:null},error:null})
      .mockResolvedValueOnce({data:{status:'ok',revision:4},error:null});
    expect(await loadNativeOutfitWear(source.verified,owner,current)).toEqual({revision:4,rows:[outfit]});
    expect(source.client.functions.invoke.mock.calls).toEqual([
      ['wear-history-mutate',{body:{action:'page',kind:'outfit',expectedRevision:null,afterId:null,expectedUserId:owner},headers:{Authorization:'Bearer pinned-owner-token'}}],
      ['wear-history-mutate',{body:{action:'revision',expectedUserId:owner},headers:{Authorization:'Bearer pinned-owner-token'}}],
    ]);
    expect(source.client.from).not.toHaveBeenCalled();expect(photos).not.toHaveBeenCalled();
  });
  it('rejects a changed final revision, invalidated owner and a Free verified plan without replay',async()=>{
    let source=fixture();
    source.client.functions.invoke.mockResolvedValueOnce({data:{status:'ok',revision:4,rows:[outfit],nextAfterId:null},error:null})
      .mockResolvedValueOnce({data:{status:'ok',revision:5},error:null});
    await expect(loadNativeOutfitWear(source.verified,owner,current)).rejects.toThrow('changed');
    expect(source.client.functions.invoke).toHaveBeenCalledTimes(2);
    source=fixture();source.session.user.id=id(901);
    await expect(loadNativeOutfitWear(source.verified,owner,current)).rejects.toThrow('Account changed');
    expect(source.client.functions.invoke).not.toHaveBeenCalled();
    await expect(loadNativeOutfitWear({...source.verified,plan:{role:'user',premium:false}},owner,current)).rejects.toThrow('Premium');
  });
});
