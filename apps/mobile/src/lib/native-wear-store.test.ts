import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
vi.mock('./native-premium',()=>({requireNativePremium:vi.fn()}));
vi.mock('./native-premium-data',()=>({loadNativePremiumPhotos:vi.fn()}));
import {requireNativePremium} from './native-premium';
import {loadNativePremiumPhotos} from './native-premium-data';
import {normalizeNativeWardrobe} from './native-style-data';
import type {NativeWearCommand,NativeWearSnapshot} from './native-wear-model';
import {loadNativeWear,mutateNativeWear} from './native-wear-store';

type Result={data:unknown;error:unknown};
const verify=vi.mocked(requireNativePremium),photos=vi.mocked(loadNativePremiumPhotos);
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(900),other=id(901),current=()=>true;
const garment=(n=1)=>({id:id(n),item_id:'historical-'+n,worn_on:'2026-01-01'});
const outfit=(n=1)=>({id:id(n),item_ids:['shirt','deleted'],outfit_name:'Work',worn_on:'2026-01-01',created_at:'2026-01-01T12:00:00.123456+00:00'});
const rawWardrobe=[{id:'shirt',name:'Oxford',category:'Shirts',color:'#ffffff',imageKey:'shirt'},
  {id:'shoes',name:'Boots',category:'Shoes',color:'#111111',imageKey:'shoes'}];
const snapshot=():NativeWearSnapshot=>({accountId:owner,revision:12,outfits:[outfit()],garments:[garment()],wardrobe:normalizeNativeWardrobe(rawWardrobe),photos:{}});
const page=(rows:unknown[],revision=12,nextAfterId:string|null=null):Result=>({data:{status:'ok',revision,rows,nextAfterId},error:null});
const httpError=(status:number,body:unknown)=>({message:'Edge request failed',context:new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})});

function fixture(){
  const results:{outfit:Result[];garment:Result[];revision:Result;mutation:Result|null;style:Result}={
    outfit:[page([outfit()])],garment:[page([garment()])],revision:{data:{status:'ok',revision:12},error:null},mutation:null,
    style:{data:{user_id:owner,wardrobe:rawWardrobe},error:null},
  };
  let token=0;
  const getSession=vi.fn(async()=>({data:{session:{user:{id:owner,email_confirmed_at:'confirmed'},access_token:'fresh-token-'+(++token)}},error:null}));
  const invoke=vi.fn(async(_name:string,{body}:{body:Record<string,unknown>;headers:Record<string,string>}):Promise<Result>=>{
    if(body.action==='page')return results[body.kind as 'outfit'|'garment'].shift()??{data:null,error:new Error('Unexpected extra page')};
    if(body.action==='revision')return results.revision;
    return results.mutation??{data:{status:'applied',revision:13,entryId:body.entryId??null,legacyPreserved:false},error:null};
  });
  const style={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn(async()=>results.style)};
  const client={auth:{getSession},functions:{invoke},from:vi.fn((table:string)=>{
    if(table==='user_style_data')return style;
    throw new Error('History must only use the Edge protocol');
  })};
  const verified={client,auth:client.auth,accountId:owner,plan:{role:'user',premium:true},token:'pinned-owner-token'} as unknown as Awaited<ReturnType<typeof requireNativePremium>>;
  verify.mockResolvedValue(verified);photos.mockResolvedValue({shirt:'signed-shirt-photo'});
  return {results,client,style,getSession,invoke,verified};
}
beforeEach(()=>vi.resetAllMocks());
afterEach(()=>vi.restoreAllMocks());

describe('native wear snapshot loading',()=>{
  it('pins both history kinds to one revision and owner, signs only owned photos and checks the session for every Edge call without switching the verified token',async()=>{
    const source=fixture();
    const loaded=await loadNativeWear(owner,current);
    expect(loaded).toMatchObject({accountId:owner,revision:12,outfits:[outfit()],garments:[garment()],photos:{shirt:'signed-shirt-photo'}});
    expect(loaded.outfits[0].item_ids).toEqual(['shirt','deleted']);
    expect(source.client.from).toHaveBeenCalledExactlyOnceWith('user_style_data');
    expect(source.style.select).toHaveBeenCalledExactlyOnceWith('user_id,wardrobe');
    expect(source.style.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
    expect(photos).toHaveBeenCalledExactlyOnceWith(source.client,owner,[{id:'shirt',imageKey:'shirt'},{id:'shoes',imageKey:'shoes'}],expect.any(Function));
    expect(verify.mock.calls).toEqual([[owner,expect.any(Function)],[owner,expect.any(Function)]]);
    expect(source.invoke.mock.calls.map(call=>call[1].body)).toEqual([
      {action:'page',kind:'outfit',expectedRevision:null,afterId:null,expectedUserId:owner},
      {action:'page',kind:'garment',expectedRevision:null,afterId:null,expectedUserId:owner},
      {action:'revision',expectedUserId:owner},
    ]);
    expect(source.invoke.mock.calls.map(call=>call[1].headers.Authorization)).toEqual(['Bearer pinned-owner-token','Bearer pinned-owner-token','Bearer pinned-owner-token']);
    expect(source.getSession).toHaveBeenCalledTimes(3);
  });
  it('loads all pages with the original revision/cursor and sorts without discarding old references',async()=>{
    const source=fixture();
    source.results.garment=[page(Array.from({length:250},(_,i)=>garment(i+1)),12,id(250)),page([garment(251)])];
    const loaded=await loadNativeWear(owner,current);
    expect(loaded.garments).toHaveLength(251);
    expect(loaded.garments[0].id).toBe(id(251));
    expect(source.invoke.mock.calls.map(call=>call[1].body)).toContainEqual({action:'page',kind:'garment',expectedRevision:12,afterId:id(250),expectedUserId:owner});
    expect(source.getSession).toHaveBeenCalledTimes(4);
  });
  it('rejects conflicting streams, changed continuation pages and a changed final revision',async()=>{
    let source=fixture();source.results.outfit=[page([outfit()],11)];
    await expect(loadNativeWear(owner,current)).rejects.toThrow('changed');
    expect(photos).not.toHaveBeenCalled();
    source=fixture();source.results.garment=[page(Array.from({length:250},(_,i)=>garment(i+1)),12,id(250)),page([garment(251)],13)];
    await expect(loadNativeWear(owner,current)).rejects.toThrow('changed');
    expect(photos).not.toHaveBeenCalled();
    source=fixture();source.results.revision={data:{status:'ok',revision:13},error:null};
    await expect(loadNativeWear(owner,current)).rejects.toThrow('changed');
    expect(photos).toHaveBeenCalledTimes(1);
  });
  it('rejects missing/malformed pages, duplicate garment days and failed reads without a partial snapshot',async()=>{
    for(const result of [{data:null,error:null},page([{...outfit(),id:'bad'}]),{data:null,error:new Error('Network failed')}]){
      const source=fixture();source.results.outfit=[result];
      await expect(loadNativeWear(owner,current)).rejects.toThrow();
    }
    const source=fixture();source.results.garment=[page([garment(),{...garment(),id:id(2)}])];
    await expect(loadNativeWear(owner,current)).rejects.toThrow('duplicated');
    expect(photos).not.toHaveBeenCalled();
  });
  it('treats a missing wardrobe as empty but never substitutes empty data for a failed or foreign row',async()=>{
    for(const data of [undefined,{}, {user_id:other,wardrobe:[]},{user_id:owner,wardrobe:null}]){
      const source=fixture();source.results.style={data,error:null};
      await expect(loadNativeWear(owner,current)).rejects.toThrow('wardrobe');
    }
    let source=fixture();source.results.style={data:null,error:new Error('Style failed')};
    await expect(loadNativeWear(owner,current)).rejects.toThrow('Style failed');
    source=fixture();source.results.style={data:null,error:null};
    const loaded=await loadNativeWear(owner,current);
    expect(loaded.wardrobe).toEqual([]);
    expect(loaded.outfits).toEqual([outfit()]);
    expect(loaded.garments).toEqual([garment()]);
    expect(photos).toHaveBeenCalledExactlyOnceWith(source.client,owner,[],expect.any(Function));
  });
  it('stops account changes at verification/session boundaries before any history request',async()=>{
    const source=fixture();
    await expect(loadNativeWear(owner,()=>false)).rejects.toThrow('Account changed');
    expect(verify).not.toHaveBeenCalled();
    verify.mockRejectedValueOnce(new Error('Premium required'));
    await expect(loadNativeWear(owner,current)).rejects.toThrow('Premium required');
    let active=true;verify.mockImplementationOnce(async()=>{active=false;return source.verified;});
    await expect(loadNativeWear(owner,()=>active)).rejects.toThrow('Account changed');
    source.getSession.mockResolvedValue({data:{session:{user:{id:other,email_confirmed_at:'confirmed'},access_token:'other-token'}},error:null});
    await expect(loadNativeWear(owner,current)).rejects.toThrow('Account changed');
    expect(source.invoke).not.toHaveBeenCalled();
    expect(photos).not.toHaveBeenCalled();
  });
  it('ignores late page/photo results and fails closed if Premium is revoked at the end',async()=>{
    let source=fixture();let active=true;
    source.invoke.mockImplementationOnce(async()=>{active=false;return page([outfit()]);});
    await expect(loadNativeWear(owner,()=>active)).rejects.toThrow('Account changed');
    expect(photos).not.toHaveBeenCalled();
    source=fixture();active=true;
    photos.mockImplementationOnce(async()=>{active=false;return {};});
    await expect(loadNativeWear(owner,()=>active)).rejects.toThrow('Account changed');
    expect(source.invoke).toHaveBeenCalledTimes(2);
    source=fixture();verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Premium revoked'));
    await expect(loadNativeWear(owner,current)).rejects.toThrow('Premium revoked');
    expect(source.invoke).toHaveBeenCalledTimes(2);
  });
});

describe('native atomic wear mutations',()=>{
  it('sends each of the six exact commands once with the captured revision and owner, and rechecks Premium before returning',async()=>{
    const commands:NativeWearCommand[]=[
      {action:'outfit_add',entryId:id(2),itemIds:['shirt','shoes'],name:'Dinner',wornOn:'2026-01-02'},
      {action:'outfit_move',entryId:id(1),wornOn:'2026-01-02'},{action:'outfit_remove',entryId:id(1)},
      {action:'manual_add',itemIds:['shirt'],wornOn:'2026-01-02'},{action:'garment_remove',entryId:id(1)},{action:'garment_reset'},
    ];
    for(const command of commands){
      const source=fixture();
      expect(await mutateNativeWear(owner,snapshot(),command,current)).toEqual({status:'applied',revision:13,legacyPreserved:false});
      expect(source.invoke).toHaveBeenCalledExactlyOnceWith('wear-history-mutate',{
        body:{...command,expectedRevision:12,expectedUserId:owner},headers:{Authorization:'Bearer pinned-owner-token'},
      });
      if(command.action==='outfit_add'||command.action==='manual_add'){
        expect(source.client.from).toHaveBeenCalledExactlyOnceWith('user_style_data');
        expect(source.style.eq).toHaveBeenCalledExactlyOnceWith('user_id',owner);
      }else expect(source.client.from).not.toHaveBeenCalled();
    }
    expect(verify.mock.calls).toEqual(Array.from({length:12},()=>[owner,expect.any(Function)]));
  });
  it('requires newly recorded items to remain in the freshly loaded owned wardrobe',async()=>{
    const command:NativeWearCommand={action:'manual_add',itemIds:['shirt'],wornOn:'2026-01-02'};
    for(const style of [{data:{user_id:owner,wardrobe:[]},error:null},{data:null,error:null},
      {data:{user_id:other,wardrobe:rawWardrobe},error:null},{data:null,error:new Error('Style read failed')}]){
      const source=fixture();source.results.style=style;
      await expect(mutateNativeWear(owner,snapshot(),command,current)).rejects.toThrow();
      expect(source.invoke).not.toHaveBeenCalled();
    }
  });
  it('rejects foreign/inactive snapshots, absent targets, reused UUIDs and malformed commands before verification',async()=>{
    const source=fixture();
    await expect(mutateNativeWear(other,snapshot(),{action:'garment_reset'},current)).rejects.toThrow('Account changed');
    await expect(mutateNativeWear(owner,snapshot(),{action:'garment_reset'},()=>false)).rejects.toThrow('Account changed');
    for(const command of [{action:'outfit_remove',entryId:id(999)},{action:'garment_remove',entryId:id(999)},
      {action:'outfit_add',entryId:id(1),itemIds:['shirt'],name:null,wornOn:'2026-01-02'},
      {action:'manual_add',itemIds:['deleted'],wornOn:'2026-01-02'}] as NativeWearCommand[]){
      await expect(mutateNativeWear(owner,snapshot(),command,current)).rejects.toThrow();
    }
    expect(verify).not.toHaveBeenCalled();
    expect(source.invoke).not.toHaveBeenCalled();
  });
  it('does not send a command after Premium failure, scope loss or a changed/unconfirmed session',async()=>{
    const source=fixture();const command:NativeWearCommand={action:'outfit_remove',entryId:id(1)};
    verify.mockRejectedValueOnce(new Error('Premium required'));
    await expect(mutateNativeWear(owner,snapshot(),command,current)).rejects.toThrow('Premium required');
    let active=true;verify.mockImplementationOnce(async()=>{active=false;return source.verified;});
    await expect(mutateNativeWear(owner,snapshot(),command,()=>active)).rejects.toThrow('Account changed');
    for(const user of [{id:other,email_confirmed_at:'confirmed'},{id:owner,email_confirmed_at:''}]){
      source.getSession.mockResolvedValueOnce({data:{session:{user,access_token:'wrong-session'}},error:null});
      await expect(mutateNativeWear(owner,snapshot(),command,current)).rejects.toThrow('Account changed');
    }
    expect(source.invoke).not.toHaveBeenCalled();
  });
  it('distinguishes planner-linked, stale and missing records without changing or replaying the action',async()=>{
    for(const [status,body,expected] of [
      [409,{status:'planner_linked',revision:12},{status:'plannerLinked',revision:12}],
      [409,{status:'conflict',revision:14},{status:'changed',revision:14}],
      [404,{status:'not_found',revision:12},{status:'changed',revision:12}],
    ] as const){
      const source=fixture();source.results.mutation={data:null,error:httpError(status,body)};
      expect(await mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},current)).toEqual(expected);
      expect(source.invoke).toHaveBeenCalledTimes(1);
      expect(source.invoke.mock.calls[0][1].body.action).toBe('outfit_remove');
      expect(source.client.from).not.toHaveBeenCalled();
    }
    expect(verify).toHaveBeenCalledTimes(6);
  });
  it('preserves the legacy warning and rejects incomplete or mismatched acknowledgements',async()=>{
    let source=fixture();source.results.mutation={data:{status:'applied',revision:13,entryId:id(1),legacyPreserved:true},error:null};
    expect(await mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},current)).toMatchObject({status:'applied',legacyPreserved:true});
    for(const data of [null,{status:'applied',revision:12,entryId:id(1),legacyPreserved:false},
      {status:'applied',revision:13,entryId:id(2),legacyPreserved:false},{status:'applied',revision:13,entryId:id(1)}]){
      source=fixture();source.results.mutation={data,error:null};
      await expect(mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},current)).rejects.toThrow('confirmed');
      expect(source.invoke).toHaveBeenCalledTimes(1);
    }
  });
  it('does not retry unknown HTTP errors, ambiguous uniqueness failures or network loss after a possible commit',async()=>{
    for(const error of [httpError(503,{status:'error',code:'operation_not_confirmed'}),httpError(409,{status:'error',code:'reload_required'}),
      httpError(409,{status:'planner_linked',revision:13}),httpError(404,{status:'conflict',revision:14}),new Error('Connection lost after commit')]){
      const source=fixture();source.results.mutation={data:null,error};
      await expect(mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},current)).rejects.toBe(error);
      expect(source.invoke).toHaveBeenCalledTimes(1);
    }
  });
  it('ignores late mutation acknowledgements and lost access after confirmation',async()=>{
    let source=fixture();let active=true;
    source.invoke.mockImplementationOnce(async()=>{active=false;return {data:{status:'applied',revision:13,entryId:id(1),legacyPreserved:false},error:null};});
    await expect(mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},()=>active)).rejects.toThrow('Account changed');
    expect(source.invoke).toHaveBeenCalledTimes(1);
    source=fixture();verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Premium revoked'));
    await expect(mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},current)).rejects.toThrow('Premium revoked');
    expect(source.invoke).toHaveBeenCalledTimes(1);
    source=fixture();active=true;
    source.results.mutation={data:null,error:{context:{status:409,clone:()=>({json:async()=>{active=false;return {status:'planner_linked',revision:12};}})}}};
    await expect(mutateNativeWear(owner,snapshot(),{action:'outfit_remove',entryId:id(1)},()=>active)).rejects.toThrow('Account changed');
    expect(source.invoke).toHaveBeenCalledTimes(1);
  });
});
