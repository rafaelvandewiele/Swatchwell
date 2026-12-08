import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {SHORTLIST_LIMIT,shortlistValues,type ShoppingItem} from '@swatchwell/outfit-engine';
vi.mock('../../lib/premium-data',()=>({requireWebPremiumData:vi.fn(),loadWebPremiumPhotos:vi.fn()}));
import {requireWebPremiumData,loadWebPremiumPhotos} from '../../lib/premium-data';
import {deleteWebShopping,loadWebShopping,saveWebShopping} from './shopping-store';

type Result={data:unknown;error:Error|null;count?:number|null};
const verify=vi.mocked(requireWebPremiumData),photos=vi.mocked(loadWebPremiumPhotos);
const accountId='account-a';
const item:ShoppingItem={name:'Oxford',category:'shirt',color:'#20334a',extraColors:['#ffffff'],pattern:'striped',brand:'Example',priceCents:12500};
const row={id:'candidate',user_id:accountId,...shortlistValues(item),updated_at:'2026-12-07T12:00:00.123456+00:00'};
const original={id:row.id,item,updatedAt:row.updated_at};
const current=()=>true;

function fixture(){
  const results:{shortlist:Result;style:Result;saved:Result;deleted:Result}={
    shortlist:{data:[row],count:1,error:null},
    style:{data:{user_id:accountId,wardrobe:[{id:'piece',name:'Trousers',category:'Trousers',color:'#ffffff',imageKey:'piece'}],
      color_profile:{profile:{undertone:'cool',value:'deep',chroma:'clear',contrast:'high'}}},error:null},
    saved:{data:row,error:null},deleted:{data:row,error:null},
  };
  let deleting=false;
  const shortlist={
    select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),limit:vi.fn(async()=>results.shortlist),
    insert:vi.fn().mockReturnThis(),update:vi.fn().mockReturnThis(),
    delete:vi.fn(function(){deleting=true;return shortlist;}),single:vi.fn(async()=>deleting?results.deleted:results.saved),
  };
  const style={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>results.style)};
  const client={from:vi.fn((table:string)=>{
    if(table==='user_shopping_shortlist')return shortlist;
    if(table==='user_style_data')return style;
    throw new Error('Unexpected table');
  })};
  const verified={client,plan:{role:'user',premium:true},token:'test-token'} as unknown as Awaited<ReturnType<typeof requireWebPremiumData>>;
  verify.mockResolvedValue(verified);photos.mockResolvedValue({piece:'signed-owned-photo'});
  return {client,shortlist,style,results,verified};
}
beforeEach(()=>vi.resetAllMocks());
afterEach(()=>vi.restoreAllMocks());

describe('web shopping account boundary',()=>{
  it('loads the latest owned window, its total and only owned garment photos before final verification',async()=>{
    const source=fixture();
    const result=await loadWebShopping(accountId,current);
    expect(result).toMatchObject({shortlist:[original],shortlistCount:1,season:'winter',photos:{piece:'signed-owned-photo'}});
    expect(result.wardrobe[0].item).toMatchObject({id:'piece',category:'pants'});
    expect(source.shortlist.select).toHaveBeenCalledWith(expect.stringContaining('updated_at'),{count:'exact'});
    expect(source.shortlist.eq).toHaveBeenCalledExactlyOnceWith('user_id',accountId);
    expect(source.shortlist.order.mock.calls).toEqual([['updated_at',{ascending:false}],['id',{ascending:true}]]);
    expect(source.shortlist.limit).toHaveBeenCalledWith(SHORTLIST_LIMIT);
    expect(source.style.eq).toHaveBeenCalledExactlyOnceWith('user_id',accountId);
    expect(photos).toHaveBeenCalledExactlyOnceWith(expect.any(Object),accountId,[{id:'piece',imageKey:'piece'}],expect.any(Function));
    expect(verify.mock.calls).toEqual([[accountId,current],[accountId,current]]);
  });
  it('allows an over-limit saved list to be read and managed instead of rejecting the whole account',async()=>{
    const source=fixture();
    source.results.shortlist={data:Array.from({length:100},(_,i)=>({...row,id:'candidate-'+i})),count:101,error:null};
    const result=await loadWebShopping(accountId,current);
    expect(result.shortlistCount).toBe(101);
    expect(result.shortlist).toHaveLength(100);
  });
  it('matches web shopping palettes by filtering and deduplicating before the extra-colour cap',async()=>{
    const source=fixture();
    const raw={id:'piece',name:'Striped trousers',category:'Trousers',color:'#FFF',pattern:'striped',brand:'Example',imageKey:'piece',
      extraColors:['#fff','#FFFFFF','#111','#111111','red',null,42,'#222','#222222','#333','#444','#555','#666']};
    const before=structuredClone(raw);
    source.results.style={data:{user_id:accountId,wardrobe:[raw,{id:'bad',name:'Invalid',category:'Trousers',color:'red',extraColors:['#fff']}]},error:null};
    const result=await loadWebShopping(accountId,current);
    expect(result.wardrobe).toHaveLength(1);
    expect(result.wardrobe[0]).toMatchObject({brand:'Example',imageKey:'piece',item:{id:'piece',name:'Striped trousers',category:'pants',
      pattern:'striped',color:'#ffffff',extraColors:['#111111','#222222','#333333','#444444','#555555']}});
    expect(raw).toEqual(before);
    expect(photos).toHaveBeenCalledExactlyOnceWith(expect.any(Object),accountId,[{id:'piece',imageKey:'piece'}],expect.any(Function));
    expect(result.photos).toEqual({piece:'signed-owned-photo'});
  });
  it('distinguishes no wardrobe from failed, malformed or foreign account data',async()=>{
    const source=fixture();
    for(const data of [undefined,{}, {user_id:'other',wardrobe:[]},{user_id:accountId,wardrobe:null}]){
      source.results.style={data,error:null};
      await expect(loadWebShopping(accountId,current)).rejects.toThrow();
    }
    expect(photos).not.toHaveBeenCalled();
    source.results.style={data:null,error:new Error('Wardrobe unavailable')};
    await expect(loadWebShopping(accountId,current)).rejects.toThrow('Wardrobe unavailable');
    source.results.style={data:null,error:null};
    expect(await loadWebShopping(accountId,current)).toMatchObject({wardrobe:[]});
    expect(photos).toHaveBeenCalledExactlyOnceWith(expect.any(Object),accountId,[],expect.any(Function));
  });
  it('rejects an incomplete or failed shortlist without exposing a partial list',async()=>{
    const source=fixture();
    source.results.shortlist={data:[row],count:2,error:null};
    await expect(loadWebShopping(accountId,current)).rejects.toThrow('complete shopping shortlist');
    source.results.shortlist={data:[{...row,user_id:'other'}],count:1,error:null};
    await expect(loadWebShopping(accountId,current)).rejects.toThrow();
    source.results.shortlist={data:null,count:null,error:new Error('Shortlist unavailable')};
    await expect(loadWebShopping(accountId,current)).rejects.toThrow('Shortlist unavailable');
    expect(photos).not.toHaveBeenCalled();
  });
  it('does not query or mutate after failed access or scope invalidation during verification',async()=>{
    const source=fixture();
    const actions=[loadWebShopping.bind(null,accountId),saveWebShopping.bind(null,accountId,item,null),
      deleteWebShopping.bind(null,accountId,original)];
    for(const action of actions){
      verify.mockRejectedValueOnce(new Error('Premium required'));
      await expect(action(current)).rejects.toThrow('Premium required');
      let active=true;
      verify.mockImplementationOnce(async()=>{active=false;return source.verified;});
      await expect(action(()=>active)).rejects.toThrow('Account changed');
    }
    expect(source.client.from).not.toHaveBeenCalled();
  });
  it('rejects late rows/photos and revoked access before returning a snapshot',async()=>{
    const source=fixture();
    let active=true;
    source.shortlist.limit.mockImplementationOnce(async()=>{active=false;return source.results.shortlist;});
    await expect(loadWebShopping(accountId,()=>active)).rejects.toThrow('Account changed');
    expect(photos).not.toHaveBeenCalled();
    active=true;
    photos.mockImplementationOnce(async()=>{active=false;return {};});
    await expect(loadWebShopping(accountId,()=>active)).rejects.toThrow('Account changed');
    verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Revoked'));
    await expect(loadWebShopping(accountId,current)).rejects.toThrow('Revoked');
  });
  it('inserts a normalized candidate only into the owner shortlist, without device image fields',async()=>{
    const source=fixture();
    const input={...item,name:' Oxford ',brand:' Example ',extraColors:['#FFF','#ffffff']};
    expect(await saveWebShopping(accountId,input,null,current)).toEqual(original);
    expect(source.client.from).toHaveBeenCalledExactlyOnceWith('user_shopping_shortlist');
    expect(source.shortlist.insert).toHaveBeenCalledExactlyOnceWith({...shortlistValues(item),user_id:accountId});
    expect(source.shortlist.update).not.toHaveBeenCalled();
    expect(source.shortlist.delete).not.toHaveBeenCalled();
  });
  it('updates only the exact owner/id/version and confirms the advanced returned timestamp',async()=>{
    const source=fixture();
    vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-06T12:00:00Z'));
    const changed={...item,priceCents:15000};
    source.results.saved={data:{...row,...shortlistValues(changed),updated_at:'2026-12-07T12:00:00.124+00:00'},error:null};
    expect((await saveWebShopping(accountId,changed,original,current)).item).toEqual(changed);
    expect(source.shortlist.update).toHaveBeenCalledExactlyOnceWith({...shortlistValues(changed),updated_at:'2026-12-07T12:00:00.124Z'});
    expect(source.shortlist.eq.mock.calls).toEqual([['user_id',accountId],['id',original.id],['updated_at',row.updated_at]]);
    expect(source.shortlist.insert).not.toHaveBeenCalled();
  });
  it('rejects conflicts, mismatched acknowledgements and uncertain save results without retry',async()=>{
    const source=fixture();
    for(const data of [null,{...row,user_id:'other'},{...row,name:'Different'}]){
      source.results.saved={data,error:null};
      await expect(saveWebShopping(accountId,item,null,current)).rejects.toThrow();
    }
    source.results.saved={data:null,error:new Error('Version conflict')};
    await expect(saveWebShopping(accountId,item,original,current)).rejects.toThrow('Version conflict');
    source.shortlist.single.mockRejectedValueOnce(new Error('Network failed after commit'));
    await expect(saveWebShopping(accountId,item,null,current)).rejects.toThrow('Network failed after commit');
    expect(source.shortlist.insert).toHaveBeenCalledTimes(4);
    expect(source.shortlist.update).toHaveBeenCalledTimes(1);
  });
  it('deletes only the original owner/id/version and confirms its complete returned row',async()=>{
    const source=fixture();
    await deleteWebShopping(accountId,original,current);
    expect(source.shortlist.eq.mock.calls).toEqual([['user_id',accountId],['id',original.id],['updated_at',row.updated_at]]);
    for(const data of [null,{...row,user_id:'other'},{...row,id:'other'},
      {...row,updated_at:'2026-12-07T12:00:00.123457Z'},{...row,name:'Different'}]){
      source.results.deleted={data,error:null};
      await expect(deleteWebShopping(accountId,original,current)).rejects.toThrow();
    }
    source.results.deleted={data:null,error:new Error('Version conflict')};
    await expect(deleteWebShopping(accountId,original,current)).rejects.toThrow('Version conflict');
    expect(source.shortlist.delete).toHaveBeenCalledTimes(7);
  });
  it('rejects late mutation results without applying or retrying them',async()=>{
    const source=fixture();
    let active=true;
    source.shortlist.single.mockImplementationOnce(async()=>{active=false;return source.results.saved;});
    await expect(saveWebShopping(accountId,item,null,()=>active)).rejects.toThrow('Account changed');
    active=true;
    source.shortlist.single.mockImplementationOnce(async()=>{active=false;return source.results.deleted;});
    await expect(deleteWebShopping(accountId,original,()=>active)).rejects.toThrow('Account changed');
    expect(source.shortlist.insert).toHaveBeenCalledTimes(1);
    expect(source.shortlist.delete).toHaveBeenCalledTimes(1);
  });
  it('never sends invalid input, invalid original stamps or already invalidated actions',async()=>{
    const source=fixture();
    await expect(saveWebShopping(accountId,{...item,name:' '},null,current)).rejects.toThrow('Invalid shopping item');
    await expect(saveWebShopping(accountId,item,{...original,updatedAt:'invalid'},current)).rejects.toThrow('has changed');
    await expect(deleteWebShopping(accountId,{...original,id:''},current)).rejects.toThrow('has changed');
    await expect(loadWebShopping(accountId,()=>false)).rejects.toThrow('Account changed');
    await expect(saveWebShopping(accountId,item,null,()=>false)).rejects.toThrow('Account changed');
    await expect(deleteWebShopping(accountId,original,()=>false)).rejects.toThrow('Account changed');
    expect(verify).not.toHaveBeenCalled();
    expect(source.client.from).not.toHaveBeenCalled();
  });
});
