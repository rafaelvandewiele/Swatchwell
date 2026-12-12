import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const fake=vi.hoisted(()=>({channel:vi.fn(),removeChannel:vi.fn(),channels:[] as {
  name:string;status?:(value:string)=>void;events:{table:string;filter:string;event:string;callback:()=>void}[]
}[]}));
vi.mock('./supabase',()=>({supabase:{channel:fake.channel,removeChannel:fake.removeChannel}}));
import {observeStyleData,retainStyleDataConnection,waitForStyleDataConnection,styleRefreshTables} from './style-data-connection';

const cleanup:Array<()=>void>=[];
beforeEach(()=>{
  fake.channels.length=0;vi.clearAllMocks();
  fake.channel.mockImplementation((name:string)=>{
    const state:{name:string;status?:(value:string)=>void;events:{table:string;filter:string;event:string;callback:()=>void}[]}={name,events:[]};
    fake.channels.push(state);
    const channel={
      on:(_kind:string,filter:{table:string;filter:string;event:string},callback:()=>void)=>{state.events.push({...filter,callback});return channel;},
      subscribe:(callback:(value:string)=>void)=>{state.status=callback;return channel;}
    };
    return channel;
  });
  fake.removeChannel.mockResolvedValue(undefined);
});
afterEach(()=>{while(cleanup.length)cleanup.pop()?.();vi.useRealTimers();});
function keep(release:()=>void){cleanup.push(release);return release;}
function event(table:string,index=0){fake.channels[index].events.find(x=>x.table===table&&x.event==='UPDATE')?.callback();}

describe('workspace realtime connection',()=>{
  it('keeps one channel across feature navigation without a redundant read',async()=>{
    keep(retainStyleDataConnection('owner-a'));
    const overview=vi.fn(),travel=vi.fn(),shopping=vi.fn();
    const releaseOverview=keep(observeStyleData('owner-a',[],overview));
    const first=waitForStyleDataConnection('owner-a');
    fake.channels[0].status?.('SUBSCRIBED');
    await first;
    expect(overview).not.toHaveBeenCalled();
    releaseOverview();
    const releaseTravel=keep(observeStyleData('owner-a',['user_travel_plans'],travel));
    await waitForStyleDataConnection('owner-a');
    expect(fake.channel).toHaveBeenCalledTimes(1);
    expect(travel).not.toHaveBeenCalled();
    event('user_shopping_shortlist');expect(travel).not.toHaveBeenCalled();
    event('user_travel_plans');expect(travel).toHaveBeenCalledTimes(1);
    event('user_style_data');expect(travel).toHaveBeenCalledTimes(2);
    releaseTravel();
    keep(observeStyleData('owner-a',['user_shopping_shortlist'],shopping));
    await waitForStyleDataConnection('owner-a');
    expect(fake.channel).toHaveBeenCalledTimes(1);
    expect(shopping).not.toHaveBeenCalled();
    fake.channels[0].status?.('SUBSCRIBED'); // Safari/tab reconnect
    expect(shopping).not.toHaveBeenCalled();
    event('user_shopping_shortlist');expect(shopping).toHaveBeenCalledTimes(1);
    expect(travel).toHaveBeenCalledTimes(2);
    expect(overview).not.toHaveBeenCalled();
  });
  it('bounds a slow initial connection without a second read on late join',async()=>{
    vi.useFakeTimers();
    keep(retainStyleDataConnection('owner-a'));
    const refresh=vi.fn();
    keep(observeStyleData('owner-a',[],refresh));
    const first=waitForStyleDataConnection('owner-a');
    const second=waitForStyleDataConnection('owner-a');
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(700);
    await Promise.all([first,second]);
    expect(refresh).not.toHaveBeenCalled();
    fake.channels[0].status?.('SUBSCRIBED');
    expect(refresh).not.toHaveBeenCalled();
    event('user_style_data');expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('isolates accounts and removes the last owner subscription',()=>{
    const a=vi.fn(),b=vi.fn();
    const release=keep(retainStyleDataConnection('owner-a'));
    const unobserve=keep(observeStyleData('owner-a',[],a));
    keep(retainStyleDataConnection('owner-b'));
    keep(observeStyleData('owner-b',[],b));
    expect(fake.channels).toHaveLength(2);
    expect(fake.channels[0].events.every(x=>x.filter==='user_id=eq.owner-a'&&['INSERT','UPDATE'].includes(x.event))).toBe(true);
    expect(fake.channels[1].events.every(x=>x.filter==='user_id=eq.owner-b')).toBe(true);
    event('user_style_data',0);expect(a).toHaveBeenCalledTimes(1);expect(b).not.toHaveBeenCalled();
    release();unobserve();
    expect(fake.removeChannel).toHaveBeenCalledTimes(1);
    event('user_style_data',0);fake.channels[0].status?.('SUBSCRIBED');
    expect(a).toHaveBeenCalledTimes(1);
    event('user_style_data',1);expect(b).toHaveBeenCalledTimes(1);
    expect(styleRefreshTables(['profiles','user_style_profiles','user_style_profiles'])).toEqual(['user_style_data','user_style_profiles']);
  });
});
