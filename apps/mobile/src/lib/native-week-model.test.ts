import {describe,it,expect} from 'vitest';
import {createEmptyWeeklyPlan} from '@swatchwell/outfit-engine';
import {readNativeWeek,weeklyWritePayload,validateCommittedWeek,preserveLockedDays,recentWeeklyHistory} from './native-week-model';
const week='2026-12-07';
const base=createEmptyWeeklyPlan(week).days;
const db=base.map(day=>({date:day.date,occasion:day.occasion,weather:day.weather,pinned:false,item_ids:null,worn_at:null}));
const row={id:'plan-a',plan_revision:3,days:db,repeat_avoidance_weeks:4};
describe('native weekly plan write contract',()=>{
  it('distinguishes no saved week from a failed or malformed response',()=>{
    expect(readNativeWeek(week,null).stamp).toBeNull();
    expect(()=>readNativeWeek(week,undefined)).toThrow();
    expect(()=>readNativeWeek(week,{...row,days:[]})).toThrow();
    expect(()=>readNativeWeek(week,{...row,days:[db[0],...db.slice(0,6)]})).toThrow();
    expect(()=>readNativeWeek(week,{...row,plan_revision:-1})).toThrow();
  });
  it('serializes the exact same calendar and preserves untouched metadata',()=>{
    const source={...row,days:db.map((day,index)=>index===1?{...day,extra:'keep'}:day)};
    const snapshot=readNativeWeek(week,source);
    const next=snapshot.days.map((day,index)=>index===0?{...day,occasion:'Formal' as const}:day);
    const payload=weeklyWritePayload(snapshot,next,2);
    expect(payload.days[0]).toMatchObject({date:week,occasion:'Formal',item_ids:null,worn_at:null});
    expect(payload.days[1]).toEqual(source.days[1]);
    expect(snapshot.days[0].occasion).toBe('Everyday');
    expect(payload.repeat_avoidance_weeks).toBe(2);
  });
  it('never alters a worn day or permits direct wear mutation',()=>{
    const source={...row,days:db.map((day,index)=>index===0?{...day,item_ids:['shirt','knit','pants','shoes'],worn_at:'2026-12-07T10:00:00Z',legacy:'preserve'}:day)};
    const snapshot=readNativeWeek(week,source);
    const edited=snapshot.days.map((day,index)=>index===1?{...day,pinned:true}:day);
    expect(weeklyWritePayload(snapshot,edited,4).days[0]).toEqual(source.days[0]);
    expect(()=>weeklyWritePayload(snapshot,snapshot.days.map(day=>({...day,wornAt:null})),4)).toThrow();
    expect(()=>weeklyWritePayload(readNativeWeek(week,row),base.map(day=>({...day,wornAt:'forged'})),4)).toThrow();
    expect(()=>weeklyWritePayload(snapshot,[...snapshot.days].reverse(),4)).toThrow();
  });
  it('accepts only a confirmed insert or exact next revision of the same plan',()=>{
    const snapshot=readNativeWeek(week,row);
    expect(validateCommittedWeek(snapshot,{...row,plan_revision:4}).stamp?.revision).toBe(4);
    for(const invalid of [null,row,{...row,id:'different',plan_revision:4},{...row,plan_revision:5}])expect(()=>validateCommittedWeek(snapshot,invalid)).toThrow();
    expect(validateCommittedWeek(readNativeWeek(week,null),{...row,plan_revision:0}).stamp?.revision).toBe(0);
  });
  it('requires the complete acknowledged payload, including unknown metadata, regardless of JSON key order',()=>{
    const snapshot=readNativeWeek(week,row);
    const changed=snapshot.days.map((day,index)=>index===0?{...day,occasion:'Formal' as const}:day);
    const payload=weeklyWritePayload(snapshot,changed,2);
    const acknowledged={...row,plan_revision:4,days:payload.days.map(day=>Object.fromEntries(Object.entries(day).reverse())),repeat_avoidance_weeks:2};
    expect(validateCommittedWeek(snapshot,acknowledged,payload).days[0].occasion).toBe('Formal');
    expect(()=>validateCommittedWeek(snapshot,{...acknowledged,days:db},payload)).toThrow('confirmed');
    expect(()=>validateCommittedWeek(snapshot,{...acknowledged,repeat_avoidance_weeks:4},payload)).toThrow('confirmed');
    expect(()=>validateCommittedWeek(snapshot,{...acknowledged,days:payload.days.map((day,i)=>i===0?{...day,unexpected:true}:day)},payload)).toThrow('confirmed');
  });
  it('preserves locked outfits and restricts repeat history to the selected weeks',()=>{
    const previous=base.map((day,index)=>index===0?{...day,pinned:true,itemIds:['missing']}:day);
    expect(preserveLockedDays(previous,base)[0]).toEqual(previous[0]);
    const history=['2026-11-09','2026-11-23','2026-12-06','2026-12-07'].map(date=>({...base[0],date}));
    expect(recentWeeklyHistory(week,2,history).map(day=>day.date)).toEqual(['2026-11-23','2026-12-06']);
    expect(recentWeeklyHistory(week,0,history)).toEqual([]);
  });
});
