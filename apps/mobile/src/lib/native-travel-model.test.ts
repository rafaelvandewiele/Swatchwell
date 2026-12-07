import {describe,expect,it} from 'vitest';
import type {TravelPlan} from '@swatchwell/outfit-engine';
import {NATIVE_TRAVEL_PAGE_SIZE,nativeTravelWritePlan,nextNativeTravelStamp,projectNativeTravelRow,readNativeTravelPage,readNativeTravelRow,
  removedNativeTravelItemIds,sameNativeTravelEntry,sameNativeTravelPlan,sortNativeTravelEntries,validateSavedNativeTravel} from './native-travel-model';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner='account-a';
const timestamp='2026-12-07T12:00:00.123456+00:00';
function plan():TravelPlan {
  return {id:id(1),input:{destination:'Paris',startDate:'2026-12-10',endDate:'2026-12-11',tripType:'city',activities:['Sightseeing'],dressCode:'Smart casual',weather:''},
    days:[{date:'2026-12-10',activity:'Sightseeing',itemIds:['shirt','pants','deleted']},{date:'2026-12-11',activity:'Dining',itemIds:['shirt','pants']}],
    entries:[{itemId:'shirt',packed:true},{itemId:'pants',packed:false},{itemId:'deleted',packed:true},{itemId:'extra',packed:true}],
    extraItemIds:['extra','deleted-extra'],essentials:[{id:'charger',name:'Phone charger',packed:false}],
    createdAt:'2026-12-06T12:00:00.000Z',updatedAt:'2026-12-07T12:00:00.000Z'};
}
function row(n=1){return {id:id(n),user_id:owner,plan:{...plan(),id:id(n)},updated_at:timestamp};}

describe('native travel raw and display plans',()=>{
  it('requires owned rows, matching UUIDs, valid dates/versions and unique nonempty identifiers',()=>{
    expect(readNativeTravelRow(row(),owner)).toMatchObject({id:id(1),userId:owner,updatedAt:timestamp});
    for(const value of [null,[],{...row(),user_id:'other'},{...row(),id:'invalid'},{...row(),plan:{...plan(),id:id(2)}},
      {...row(),updated_at:'2026-02-30T12:00:00Z'},{...row(),updated_at:null},
      {...row(),plan:{...plan(),createdAt:'yesterday'}},
      {...row(),plan:{...plan(),days:[{date:'2026-12-10',activity:'Sightseeing',itemIds:[]}]}},
      {...row(),plan:{...plan(),days:plan().days.map(day=>({...day,itemIds:['shirt','shirt']}))}},
      {...row(),plan:{...plan(),entries:[{itemId:'shirt',packed:false},{itemId:'shirt',packed:true}]}},
      {...row(),plan:{...plan(),essentials:[{id:'x',name:' ',packed:false}]}},
      {...row(),plan:{...plan(),essentials:[{id:'x',name:'One',packed:false},{id:'x',name:'Two',packed:true}]}},
      {...row(),plan:{...plan(),extraItemIds:['extra','extra']}},
    ])expect(()=>readNativeTravelRow(value,owner)).toThrow();
  });
  it('keeps stale references in detached raw data while sanitizing only the display projection',()=>{
    const source=row();
    const raw=readNativeTravelRow(source,owner);
    const entry=projectNativeTravelRow(raw,new Set(['shirt','pants','extra']));
    expect(removedNativeTravelItemIds(entry)).toEqual(['deleted','deleted-extra']);
    expect(entry.plan.days[0].itemIds).toEqual(['shirt','pants']);
    expect(entry.plan.entries).toEqual([{itemId:'shirt',packed:true},{itemId:'pants',packed:false},{itemId:'extra',packed:true}]);
    expect(entry.plan.updatedAt).toBe(source.plan.updatedAt);
    entry.plan.essentials[0].packed=true;
    entry.plan.input.activities.push('Beach');
    expect(entry.rawPlan.essentials[0].packed).toBe(false);
    expect(entry.rawPlan.input.activities).toEqual(['Sightseeing']);
    expect(entry.rawPlan.days[0].itemIds).toContain('deleted');
    expect(source.plan).toEqual(plan());
  });
  it('allows empty outfits, legacy absent extras and many essentials without a new small cap',()=>{
    const source={...row(),plan:{...plan(),days:plan().days.map(day=>({...day,itemIds:[]})),entries:[],extraItemIds:undefined,
      essentials:Array.from({length:300},(_,i)=>({id:'essential-'+i,name:'Essential '+i,packed:false}))}};
    const stored=readNativeTravelRow(source,owner);
    expect(stored.rawPlan.essentials).toHaveLength(300);
    expect(projectNativeTravelRow(stored,new Set()).plan.days.every(day=>day.itemIds.length===0)).toBe(true);
  });
  it('compares raw JSON and full microsecond versions, independently of wardrobe projection',()=>{
    const raw=readNativeTravelRow(row(),owner);
    const before=projectNativeTravelRow(raw,new Set(['shirt','pants']));
    const after=projectNativeTravelRow(raw,new Set());
    expect(sameNativeTravelEntry(before,after)).toBe(true);
    expect(sameNativeTravelEntry(before,{...after,updatedAt:'2026-12-07T13:00:00.123456+01:00'})).toBe(true);
    expect(sameNativeTravelEntry(before,{...after,updatedAt:'2026-12-07T12:00:00.123457Z'})).toBe(false);
    expect(sameNativeTravelEntry(before,{...after,userId:'other'})).toBe(false);
    expect(sameNativeTravelEntry(before,{...after,rawPlan:{...after.rawPlan,input:{...after.rawPlan.input,destination:'Rome'}}})).toBe(false);
    expect(sameNativeTravelEntry(before,null)).toBe(false);
    expect(sameNativeTravelEntry(null,undefined)).toBe(true);
    expect(sameNativeTravelPlan(plan(),{...plan(),days:[...plan().days].reverse()})).toBe(false);
  });
});

describe('native travel pagination and ordering',()=>{
  it('accepts all pages with exact remaining counts and a strictly increasing stable cursor',()=>{
    const first=readNativeTravelPage(Array.from({length:NATIVE_TRAVEL_PAGE_SIZE},(_,i)=>row(i+1)),102,owner,null,null);
    expect(first.rows).toHaveLength(100);
    expect(first).toMatchObject({remaining:2,nextAfterId:id(100)});
    const second=readNativeTravelPage([row(101),row(102)],2,owner,first.nextAfterId,first.remaining);
    expect(second).toMatchObject({remaining:0,nextAfterId:null});
    expect(readNativeTravelPage([],0,owner,null,null)).toEqual({rows:[],remaining:0,nextAfterId:null});
  });
  it('rejects truncated, duplicated, reordered or concurrently changed page windows',()=>{
    for(const [data,count,after,remaining] of [
      [[row()],2,null,null],[[],null,null,null],[[],1,null,null],[[],0,id(1),1],
      [[row(2)],1,id(2),1],[[row(2),row(2)],2,null,null],[[row(3),row(2)],2,null,null],
      [[row(3)],1,id(2),2],
    ] as const)expect(()=>readNativeTravelPage(data,count,owner,after,remaining)).toThrow();
  });
  it('sorts the complete list by microsecond update time without mutating input order',()=>{
    const first=projectNativeTravelRow(readNativeTravelRow(row(1),owner),new Set());
    const second=projectNativeTravelRow(readNativeTravelRow({...row(2),updated_at:'2026-12-07T12:00:00.123457Z'},owner),new Set());
    const source=[first,second];
    expect(sortNativeTravelEntries(source).map(entry=>entry.id)).toEqual([id(2),id(1)]);
    expect(source.map(entry=>entry.id)).toEqual([id(1),id(2)]);
  });
});

describe('native travel writes and acknowledgements',()=>{
  it('preserves unknown metadata during an explicit display-plan edit and does not mutate the source',()=>{
    const source={...row(),plan:{...plan(),future:{keep:true},input:{...plan().input,locale:'nl'},
      days:plan().days.map(day=>({...day,note:'keep day'})),entries:plan().entries.map(entry=>({...entry,source:'keep entry'})),
      essentials:plan().essentials.map(entry=>({...entry,notes:'keep essential'}))}};
    const entry=projectNativeTravelRow(readNativeTravelRow(source,owner),new Set(['shirt','pants','extra']));
    const next={...entry.plan,entries:entry.plan.entries.map(value=>({...value,packed:true})),essentials:entry.plan.essentials.map(value=>({...value,packed:true}))};
    const stamp='2026-12-08T12:00:00.000Z';
    const saved=nativeTravelWritePlan(next,entry,stamp);
    expect(saved).toMatchObject({future:{keep:true},input:{locale:'nl'},updatedAt:stamp,
      days:[{note:'keep day'},{note:'keep day'}],entries:[{source:'keep entry'},{source:'keep entry'},{source:'keep entry'}],
      essentials:[{notes:'keep essential',packed:true}]});
    expect(saved.days[0].itemIds).not.toContain('deleted');
    expect(entry.rawPlan.days[0].itemIds).toContain('deleted');
    expect(entry.rawPlan.essentials[0].packed).toBe(false);
    expect(()=>nativeTravelWritePlan({...next,id:id(2)},entry,stamp)).toThrow();
    expect(()=>nativeTravelWritePlan({...next,createdAt:stamp},entry,stamp)).toThrow();
  });
  it('retains the generated primary key on create and advances versions with a slow device clock',()=>{
    expect(nextNativeTravelStamp(timestamp,0)).toBe('2026-12-07T12:00:00.124Z');
    expect(nextNativeTravelStamp('2026-12-07T12:00:00.124Z',0)).toBe('2026-12-07T12:00:00.125Z');
    expect(nativeTravelWritePlan(plan(),null,'2026-12-08T00:00:00.000Z').id).toBe(id(1));
    expect(()=>nextNativeTravelStamp('invalid')).toThrow();
  });
  it('confirms exact owner, id, timestamp and complete JSON irrespective of object-key order',()=>{
    const stamp='2026-12-08T12:00:00.000Z';
    const expected=nativeTravelWritePlan(plan(),null,stamp);
    const reverse=Object.fromEntries(Object.entries(expected).reverse());
    expect(()=>validateSavedNativeTravel({...row(),plan:reverse,updated_at:'2026-12-08T12:00:00+00:00'},owner,expected,stamp)).not.toThrow();
    for(const changed of [{user_id:'other'},{id:id(2)},{updated_at:timestamp},
      {plan:{...expected,input:{...expected.input,destination:'Rome'}}},
      {plan:{...expected,unexpected:true}}]){
      expect(()=>validateSavedNativeTravel({...row(),plan:expected,updated_at:stamp,...changed},owner,expected,stamp)).toThrow();
    }
  });
});
