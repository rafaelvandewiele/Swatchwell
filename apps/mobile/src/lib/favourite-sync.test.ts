import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const mocked=vi.hoisted(()=>({client:null as unknown}));
vi.mock('./supabase',()=>({get supabase(){return mocked.client;}}));
import {saveFavouriteChange} from './favourite-sync';

const owner='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const stamp='2026-12-07T12:00:00.123456+00:00';
const first={outfit:{id:'first',items:[{id:'shirt'},{id:'pants'}]}};
const second={outfit:{id:'second',items:[{id:'pants'},{id:'shoes'}]}};
const change={outfitId:'first',entry:first};
const row=(savedOutfits:unknown[]=[])=>({user_id:owner,wardrobe:[{id:'shirt'},{id:'pants'},{id:'shoes'}],saved_outfits:savedOutfits,updated_at:stamp});
type Result={data:unknown;error:Error|null};

function fixture(){
  const results:{reads:Result[];writes:Result[]}={reads:[],writes:[]};
  const session={user:{id:owner,email_confirmed_at:'confirmed'},access_token:'current-token'};
  const getSession=vi.fn(async()=>({data:{session},error:null as Error|null}));
  const getUser=vi.fn(async()=>({data:{user:{id:owner,email_confirmed_at:'confirmed'}},error:null as Error|null}));
  let writing=false,payload:{saved_outfits:unknown[];updated_at:string}|null=null;
  const table={
    select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
    update:vi.fn((values:{saved_outfits:unknown[];updated_at:string})=>{writing=true;payload=values;return table;}),
    maybeSingle:vi.fn(async():Promise<Result>=>writing
      ?results.writes.shift()??{data:{user_id:owner,updated_at:payload?.updated_at},error:null}
      :results.reads.shift()??{data:row(),error:null}),
  };
  const client={auth:{getSession,getUser},from:vi.fn((name:string)=>{
    if(name!=='user_style_data')throw new Error('Unexpected favourite table');
    writing=false;return table;
  })};
  mocked.client=client;
  return {client,getSession,getUser,session,table,results};
}
beforeEach(()=>{vi.resetAllMocks();mocked.client=null;});
afterEach(()=>vi.restoreAllMocks());

describe('native favourite account and acknowledgement boundaries',()=>{
  it('uses the exact owner and raw revision, preserving microseconds while accepting an equivalent returned timestamp',async()=>{
    const source=fixture();
    vi.spyOn(Date,'now').mockReturnValue(0);
    source.results.writes=[{data:{user_id:owner,updated_at:'2026-12-07T12:00:00.124000+00:00'},error:null}];
    expect(await saveFavouriteChange(owner,change,()=>true)).toEqual([first]);
    expect(source.table.select.mock.calls).toEqual([['user_id,wardrobe,saved_outfits,updated_at'],['user_id,updated_at']]);
    expect(source.table.eq.mock.calls).toEqual([['user_id',owner],['user_id',owner],['updated_at',stamp]]);
    expect(source.table.update).toHaveBeenCalledExactlyOnceWith({saved_outfits:[first],updated_at:'2026-12-07T12:00:00.124Z'});
    expect(source.getUser).toHaveBeenCalledTimes(1);
    expect(source.getSession).toHaveBeenCalledTimes(6);
  });
  it('keeps already-applied add/remove idempotent without issuing another write',async()=>{
    const source=fixture();
    source.results.reads=[{data:row([first,{legacy:true}]),error:null}];
    expect(await saveFavouriteChange(owner,change)).toEqual([first,{legacy:true}]);
    source.results.reads=[{data:row([second]),error:null}];
    expect(await saveFavouriteChange(owner,{outfitId:'first',entry:null})).toEqual([second]);
    expect(source.table.update).not.toHaveBeenCalled();
  });
  it('re-reads a legitimate CAS conflict and preserves another device\'s favourites',async()=>{
    const source=fixture();
    source.results.reads=[{data:row(),error:null},{data:row([second,{legacy:true}]),error:null}];
    source.results.writes=[{data:null,error:null}];
    expect(await saveFavouriteChange(owner,change,()=>true)).toEqual([second,{legacy:true},first]);
    expect(source.table.update).toHaveBeenCalledTimes(2);
    expect(source.table.update.mock.calls[1][0].saved_outfits).toEqual([second,{legacy:true},first]);
    expect(source.getSession).toHaveBeenCalledTimes(10);
  });
  it('retains the shared four-attempt conflict limit without treating an empty acknowledgement as success',async()=>{
    const source=fixture();
    source.results.writes=Array.from({length:4},()=>({data:null,error:null}));
    await expect(saveFavouriteChange(owner,change,()=>true)).rejects.toThrow('Refresh');
    expect(source.table.update).toHaveBeenCalledTimes(4);
  });
  it('rejects inactive scopes and foreign/unconfirmed sessions before server auth or a query',async()=>{
    const source=fixture();
    await expect(saveFavouriteChange(owner,change,()=>false)).rejects.toThrow('account changed');
    expect(source.getSession).not.toHaveBeenCalled();
    for(const user of [{id:other,email_confirmed_at:'confirmed'},{id:owner,email_confirmed_at:''}]){
      source.getSession.mockResolvedValueOnce({data:{session:{...source.session,user}},error:null});
      await expect(saveFavouriteChange(owner,change)).rejects.toThrow('account changed');
    }
    source.getSession.mockResolvedValueOnce({data:{session:source.session},error:new Error('Session failed')});
    await expect(saveFavouriteChange(owner,change)).rejects.toThrow('account changed');
    expect(source.getUser).not.toHaveBeenCalled();
    expect(source.client.from).not.toHaveBeenCalled();
  });
  it('requires server-confirmed owner auth and stops a scope invalidated during auth',async()=>{
    const source=fixture();
    for(const user of [{id:other,email_confirmed_at:'confirmed'},{id:owner,email_confirmed_at:''}]){
      source.getUser.mockResolvedValueOnce({data:{user},error:null});
      await expect(saveFavouriteChange(owner,change)).rejects.toThrow('account changed');
    }
    source.getUser.mockResolvedValueOnce({data:{user:{id:owner,email_confirmed_at:'confirmed'}},error:new Error('Auth failed')});
    await expect(saveFavouriteChange(owner,change)).rejects.toThrow('account changed');
    let active=true;
    source.getUser.mockImplementationOnce(async()=>{active=false;return {data:{user:{id:owner,email_confirmed_at:'confirmed'}},error:null};});
    await expect(saveFavouriteChange(owner,change,()=>active)).rejects.toThrow('account changed');
    expect(source.client.from).not.toHaveBeenCalled();
  });
  it('stops account/scope changes around the read instead of dispatching a write from an old snapshot',async()=>{
    let source=fixture();let active=true;
    source.table.maybeSingle.mockImplementationOnce(async()=>{active=false;return {data:row(),error:null};});
    await expect(saveFavouriteChange(owner,change,()=>active)).rejects.toThrow('account changed');
    expect(source.table.update).not.toHaveBeenCalled();
    for(const changedCall of [3,4,5]){
      source=fixture();let count=0;
      source.getSession.mockImplementation(async()=>({data:{session:{...source.session,user:{id:++count>=changedCall?other:owner,email_confirmed_at:'confirmed'}}},error:null}));
      await expect(saveFavouriteChange(owner,change)).rejects.toThrow('account changed');
      expect(source.table.update).not.toHaveBeenCalled();
    }
  });
  it('rejects foreign/malformed read data, including invalid versions even for an already-saved favourite',async()=>{
    for(const data of [undefined,[],{...row(),user_id:other},{...row(),wardrobe:null},{...row(),saved_outfits:null},
      {...row([first]),updated_at:'2026-02-30T12:00:00Z'},{...row([first]),updated_at:'not-a-version'}]){
      const source=fixture();source.results.reads=[{data,error:null}];
      await expect(saveFavouriteChange(owner,change)).rejects.toThrow('Invalid cloud style data');
      expect(source.table.update).not.toHaveBeenCalled();
    }
    const source=fixture();source.results.reads=[{data:null,error:null}];
    await expect(saveFavouriteChange(owner,change)).rejects.toThrow('cloud wardrobe');
    expect(source.table.update).not.toHaveBeenCalled();
  });
  it('does not continue a CAS retry after its account scope has been invalidated',async()=>{
    const source=fixture();let active=true;
    source.table.maybeSingle.mockResolvedValueOnce({data:row(),error:null}).mockImplementationOnce(async()=>{active=false;return {data:null,error:null};});
    await expect(saveFavouriteChange(owner,change,()=>active)).rejects.toThrow('account changed');
    expect(source.table.update).toHaveBeenCalledTimes(1);
    expect(source.table.maybeSingle).toHaveBeenCalledTimes(2);
  });
  it('ignores a possibly applied response after a scope or session change without replaying it',async()=>{
    let source=fixture();let active=true;
    source.table.maybeSingle.mockResolvedValueOnce({data:row(),error:null}).mockImplementationOnce(async()=>{
      active=false;return {data:{user_id:owner,updated_at:source.table.update.mock.calls[0][0].updated_at},error:null};
    });
    await expect(saveFavouriteChange(owner,change,()=>active)).rejects.toThrow('account changed');
    expect(source.table.update).toHaveBeenCalledTimes(1);
    source=fixture();let count=0;
    source.getSession.mockImplementation(async()=>({data:{session:{...source.session,user:{id:++count>=6?other:owner,email_confirmed_at:'confirmed'}}},error:null}));
    await expect(saveFavouriteChange(owner,change)).rejects.toThrow('account changed');
    expect(source.table.update).toHaveBeenCalledTimes(1);
  });
  it('rejects foreign, missing or different write acknowledgements without another CAS attempt',async()=>{
    vi.spyOn(Date,'now').mockReturnValue(0);
    for(const data of [undefined,[],{}, {user_id:other,updated_at:'2026-12-07T12:00:00.124Z'},
      {user_id:owner},{user_id:owner,updated_at:'2026-12-07T12:00:00.124001Z'}, {user_id:owner,updated_at:'invalid'}]){
      const source=fixture();source.results.writes=[{data,error:null}];
      await expect(saveFavouriteChange(owner,change)).rejects.toThrow('could not be confirmed');
      expect(source.table.update).toHaveBeenCalledTimes(1);
    }
  });
  it('propagates read/write/network failures and deleted-wardrobe rejection without replaying an uncertain write',async()=>{
    let source=fixture();const readError=new Error('Read failed');
    source.results.reads=[{data:null,error:readError}];
    await expect(saveFavouriteChange(owner,change)).rejects.toBe(readError);
    expect(source.table.update).not.toHaveBeenCalled();
    source=fixture();source.results.reads=[{data:{...row(),wardrobe:[{id:'pants'}]},error:null}];
    await expect(saveFavouriteChange(owner,change)).rejects.toThrow('no longer');
    expect(source.table.update).not.toHaveBeenCalled();
    source=fixture();const writeError=new Error('Connection lost after commit');
    source.results.writes=[{data:null,error:writeError}];
    await expect(saveFavouriteChange(owner,change)).rejects.toBe(writeError);
    expect(source.table.update).toHaveBeenCalledTimes(1);
    source=fixture();source.table.maybeSingle.mockResolvedValueOnce({data:row(),error:null}).mockRejectedValueOnce(writeError);
    await expect(saveFavouriteChange(owner,change)).rejects.toBe(writeError);
    expect(source.table.update).toHaveBeenCalledTimes(1);
  });
});
