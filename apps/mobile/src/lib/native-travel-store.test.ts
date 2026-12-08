import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {TravelPlan} from '@swatchwell/outfit-engine';
vi.mock('./native-premium-data',()=>({requireNativePremiumData:vi.fn(),loadNativePremiumPhotos:vi.fn()}));
import {requireNativePremiumData,loadNativePremiumPhotos} from './native-premium-data';
import {projectNativeTravelRow,readNativeTravelRow} from './native-travel-model';
import {deleteNativeTravel,loadNativeTravel,saveNativeTravel} from './native-travel-store';

type Result={data:unknown;error:Error|null;count?:number|null};
const verify=vi.mocked(requireNativePremiumData),photos=vi.mocked(loadNativePremiumPhotos);
const owner='account-a';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const stamp='2026-12-07T12:00:00.123456+00:00';
const current=()=>true;
function plan(n=1):TravelPlan {
  return {id:id(n),input:{destination:'Paris',startDate:'2026-12-10',endDate:'2026-12-10',tripType:'city',activities:['Sightseeing'],dressCode:'Casual',weather:''},
    days:[{date:'2026-12-10',activity:'Sightseeing',itemIds:['shirt','deleted']}],entries:[{itemId:'shirt',packed:true},{itemId:'deleted',packed:false}],
    essentials:[{id:'charger',name:'Charger',packed:false}],extraItemIds:[],createdAt:'2026-12-06T12:00:00.000Z',updatedAt:'2026-12-07T12:00:00.000Z'};
}
function row(n=1){return {id:id(n),user_id:owner,plan:plan(n),updated_at:stamp};}
function original(){return projectNativeTravelRow(readNativeTravelRow(row(),owner),new Set(['shirt']));}

function fixture(){
  const results:{pages:Result[];style:Result;saved:Result|null;deleted:Result}={
    pages:[{data:[row()],count:1,error:null}],saved:null,deleted:{data:row(),error:null},
    style:{data:{user_id:owner,wardrobe:[{id:'shirt',name:'Oxford',category:'Shirts',color:'#ffffff',extraColors:['#fff','#aaa','#aaa'],imageKey:'shirt'}],
      color_profile:{profile:{undertone:'cool',value:'deep',chroma:'clear',contrast:'high'}}},error:null},
  };
  let deleting=false,payload:Record<string,unknown>={};
  const plans={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),gt:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),
    limit:vi.fn(async()=>results.pages.shift()??{data:[],count:0,error:null}),
    insert:vi.fn(function(values:Record<string,unknown>){payload=values;return plans;}),
    update:vi.fn(function(values:Record<string,unknown>){payload=values;return plans;}),
    delete:vi.fn(function(){deleting=true;return plans;}),
    single:vi.fn(async()=>deleting?results.deleted:results.saved??{data:{...row(),...payload},error:null}),
  };
  const style={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>results.style)};
  const client={from:vi.fn((table:string)=>{
    if(table==='user_travel_plans')return plans;
    if(table==='user_style_data')return style;
    throw new Error('Unexpected table');
  })};
  const verified={client,plan:{role:'user',premium:true},token:'test-token'} as unknown as Awaited<ReturnType<typeof requireNativePremiumData>>;
  verify.mockResolvedValue(verified);photos.mockResolvedValue({shirt:'signed-owned-photo'});
  return {client,plans,style,results,verified};
}
beforeEach(()=>vi.resetAllMocks());
afterEach(()=>vi.restoreAllMocks());

describe('native travel loading',()=>{
  it('verifies owner and access, preserves raw plans and uses only owned wardrobe photos',async()=>{
    const source=fixture();
    const loaded=await loadNativeTravel(owner,current);
    expect(loaded).toMatchObject({season:'winter',photos:{shirt:'signed-owned-photo'}});
    expect(loaded.plans[0].rawPlan.days[0].itemIds).toEqual(['shirt','deleted']);
    expect(loaded.plans[0].plan.days[0].itemIds).toEqual(['shirt']);
    expect(loaded.wardrobe[0].item.extraColors).toEqual(['#ffffff','#aaaaaa','#aaaaaa']);
    expect(source.plans.select).toHaveBeenCalledWith('id,user_id,plan,updated_at',{count:'exact'});
    expect(source.plans.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(source.style.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(photos).toHaveBeenCalledExactlyOnceWith(source.client,owner,[{id:'shirt',imageKey:'shirt'}],current);
    expect(verify.mock.calls).toEqual([[owner,current],[owner,current]]);
    expect(source.plans.update).not.toHaveBeenCalled();
    expect(source.plans.insert).not.toHaveBeenCalled();
  });
  it('paginates beyond 100 plans by stable ID with exact remaining counts',async()=>{
    const source=fixture();
    source.results.pages=[{data:Array.from({length:100},(_,i)=>row(i+1)),count:102,error:null},
      {data:[row(101),row(102)],count:2,error:null}];
    const loaded=await loadNativeTravel(owner,current);
    expect(loaded.plans).toHaveLength(102);
    expect(source.plans.gt).toHaveBeenCalledExactlyOnceWith('id',id(100));
    expect(source.plans.limit.mock.calls).toEqual([[100],[100]]);
    expect(source.plans.eq.mock.calls).toEqual([['user_id',owner],['user_id',owner]]);
  });
  it('rejects query errors, malformed or foreign rows, incomplete pages and changed remaining counts',async()=>{
    const source=fixture();
    for(const result of [{data:[row()],count:2,error:null},{data:[{...row(),user_id:'other'}],count:1,error:null},
      {data:[{...row(),plan:{}}],count:1,error:null},{data:null,count:null,error:new Error('Read failed')}]){
      source.results.pages=[result];
      await expect(loadNativeTravel(owner,current)).rejects.toThrow();
    }
    source.results.pages=[{data:Array.from({length:100},(_,i)=>row(i+1)),count:102,error:null},
      {data:[row(101)],count:1,error:null}];
    await expect(loadNativeTravel(owner,current)).rejects.toThrow('complete travel plans');
    expect(photos).not.toHaveBeenCalled();
  });
  it('treats a missing wardrobe as empty but rejects failed, malformed or foreign wardrobe data',async()=>{
    const source=fixture();
    for(const data of [undefined,{}, {user_id:'other',wardrobe:[]},{user_id:owner,wardrobe:null}]){
      source.results.pages=[{data:[row()],count:1,error:null}];source.results.style={data,error:null};
      await expect(loadNativeTravel(owner,current)).rejects.toThrow('wardrobe');
    }
    source.results.style={data:null,error:new Error('Wardrobe unavailable')};
    await expect(loadNativeTravel(owner,current)).rejects.toThrow('Wardrobe unavailable');
    source.results.pages=[{data:[row()],count:1,error:null}];source.results.style={data:null,error:null};
    const loaded=await loadNativeTravel(owner,current);
    expect(loaded.wardrobe).toEqual([]);
    expect(loaded.plans[0].plan.entries).toEqual([]);
    expect(loaded.plans[0].rawPlan.entries).toHaveLength(2);
    expect(photos).toHaveBeenCalledExactlyOnceWith(source.client,owner,[],current);
  });
  it('stops late page/photo results and rejects a revoked final account verification',async()=>{
    const source=fixture();
    let active=true;
    source.plans.limit.mockImplementationOnce(async()=>{active=false;return {data:[row()],count:1,error:null};});
    await expect(loadNativeTravel(owner,()=>active)).rejects.toThrow('Account changed');
    expect(photos).not.toHaveBeenCalled();
    active=true;source.results.pages=[{data:[row()],count:1,error:null}];
    photos.mockImplementationOnce(async()=>{active=false;return {};});
    await expect(loadNativeTravel(owner,()=>active)).rejects.toThrow('Account changed');
    source.results.pages=[{data:[row()],count:1,error:null}];
    verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Revoked'));
    await expect(loadNativeTravel(owner,current)).rejects.toThrow('Revoked');
  });
});

describe('native travel mutation boundary',()=>{
  it('does not send reads/writes after access failure or an account change during verification',async()=>{
    const source=fixture();
    const actions=[loadNativeTravel.bind(null,owner),saveNativeTravel.bind(null,owner,plan(),null),deleteNativeTravel.bind(null,owner,original())];
    for(const action of actions){
      verify.mockRejectedValueOnce(new Error('Premium required'));
      await expect(action(current)).rejects.toThrow('Premium required');
      let active=true;verify.mockImplementationOnce(async()=>{active=false;return source.verified;});
      await expect(action(()=>active)).rejects.toThrow('Account changed');
    }
    expect(source.client.from).not.toHaveBeenCalled();
  });
  it('inserts the retained generated ID into travel plans only, without an upsert',async()=>{
    const source=fixture();
    vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-08T12:00:00Z'));
    await saveNativeTravel(owner,plan(),null,current);
    expect(source.client.from).toHaveBeenCalledExactlyOnceWith('user_travel_plans');
    expect(source.plans.insert).toHaveBeenCalledExactlyOnceWith({id:id(1),user_id:owner,plan:{...plan(),updatedAt:'2026-12-08T12:00:00.000Z'},updated_at:'2026-12-08T12:00:00.000Z'});
    expect(source.plans.update).not.toHaveBeenCalled();
  });
  it('updates the exact owner/id/raw version and advances the acknowledged timestamp',async()=>{
    const source=fixture();
    const previous=original();
    vi.spyOn(Date,'now').mockReturnValue(0);
    const changed={...previous.plan,essentials:previous.plan.essentials.map(value=>({...value,packed:true}))};
    await saveNativeTravel(owner,changed,previous,current);
    expect(source.plans.update).toHaveBeenCalledExactlyOnceWith({plan:{...changed,updatedAt:'2026-12-07T12:00:00.124Z'},updated_at:'2026-12-07T12:00:00.124Z'});
    expect(source.plans.eq.mock.calls).toEqual([['user_id',owner],['id',id(1)],['updated_at',stamp]]);
    expect(source.plans.insert).not.toHaveBeenCalled();
  });
  it('rejects conflicts and mismatched or uncertain acknowledgements without replaying writes',async()=>{
    const source=fixture();
    for(const saved of [null,{...row(),user_id:'other'},{...row(),id:id(2)},{...row(),plan:{...plan(),essentials:[]}}]){
      source.results.saved={data:saved,error:null};
      await expect(saveNativeTravel(owner,plan(),null,current)).rejects.toThrow();
    }
    source.results.saved={data:null,error:new Error('Version conflict')};
    await expect(saveNativeTravel(owner,original().plan,original(),current)).rejects.toThrow('Version conflict');
    source.plans.single.mockRejectedValueOnce(new Error('Network failed after commit'));
    await expect(saveNativeTravel(owner,plan(),null,current)).rejects.toThrow('Network failed after commit');
    expect(source.plans.insert).toHaveBeenCalledTimes(5);
    expect(source.plans.update).toHaveBeenCalledTimes(1);
  });
  it('deletes only the original row version and confirms the full raw JSON before reporting success',async()=>{
    const source=fixture();
    await deleteNativeTravel(owner,original(),current);
    expect(source.plans.eq.mock.calls).toEqual([['user_id',owner],['id',id(1)],['updated_at',stamp]]);
    for(const data of [null,{...row(),user_id:'other'},{...row(),id:id(2)},
      {...row(),updated_at:'2026-12-07T12:00:00.123457Z'},{...row(),plan:{...plan(),essentials:[]}}]){
      source.results.deleted={data,error:null};
      await expect(deleteNativeTravel(owner,original(),current)).rejects.toThrow();
    }
    expect(source.plans.delete).toHaveBeenCalledTimes(6);
  });
  it('ignores late mutation acknowledgements and never automatically retries',async()=>{
    const source=fixture();
    let active=true;
    source.plans.single.mockImplementationOnce(async()=>{active=false;return {data:row(),error:null};});
    await expect(saveNativeTravel(owner,plan(),null,()=>active)).rejects.toThrow('Account changed');
    active=true;
    source.plans.single.mockImplementationOnce(async()=>{active=false;return {data:row(),error:null};});
    await expect(deleteNativeTravel(owner,original(),()=>active)).rejects.toThrow('Account changed');
    expect(source.plans.insert).toHaveBeenCalledTimes(1);
    expect(source.plans.delete).toHaveBeenCalledTimes(1);
  });
  it('rejects invalid plans, identities, foreign originals and inactive scopes before any query',async()=>{
    const source=fixture();
    await expect(saveNativeTravel(owner,{...plan(),id:'invalid'},null,current)).rejects.toThrow();
    await expect(saveNativeTravel(owner,{...plan(),id:id(2)},original(),current)).rejects.toThrow();
    await expect(saveNativeTravel(owner,plan(),{...original(),userId:'other'},current)).rejects.toThrow();
    await expect(deleteNativeTravel(owner,{...original(),updatedAt:'invalid'},current)).rejects.toThrow();
    await expect(loadNativeTravel(owner,()=>false)).rejects.toThrow('Account changed');
    await expect(saveNativeTravel(owner,plan(),null,()=>false)).rejects.toThrow('Account changed');
    await expect(deleteNativeTravel(owner,original(),()=>false)).rejects.toThrow('Account changed');
    expect(verify).not.toHaveBeenCalled();
    expect(source.client.from).not.toHaveBeenCalled();
  });
  it('does not confirm a write or replay it if access changes after the server acknowledgement',async()=>{
    const source=fixture();
    verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Revoked'));
    await expect(saveNativeTravel(owner,plan(),null,current)).rejects.toThrow('Revoked');
    expect(source.plans.insert).toHaveBeenCalledTimes(1);
    expect(source.plans.update).not.toHaveBeenCalled();
    verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Revoked'));
    await expect(deleteNativeTravel(owner,original(),current)).rejects.toThrow('Revoked');
    expect(source.plans.delete).toHaveBeenCalledTimes(1);
  });
});
