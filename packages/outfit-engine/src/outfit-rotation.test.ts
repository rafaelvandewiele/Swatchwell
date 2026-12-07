import {execFileSync} from 'node:child_process';
import {describe,expect,it} from 'vitest';
import {filterRecentOutfits,isGarmentAvailable,isWithinRepeatWindow,outfitSignature,sortWearHistory} from './outfit-rotation';

describe('shared outfit rotation',()=>{
  it('preserves availability defaults/override and order-independent deduplicated signatures',()=>{
    expect(isGarmentAvailable(undefined)).toBe(true);
    expect(isGarmentAvailable('available')).toBe(true);
    for(const status of ['laundry','repair','unavailable'] as const){
      expect(isGarmentAvailable(status)).toBe(false);
      expect(isGarmentAvailable(status,true)).toBe(true);
    }
    const ids=['shoes','shirt','pants','shirt'];
    expect(outfitSignature(ids)).toBe('pants|shirt|shoes');
    expect(ids).toEqual(['shoes','shirt','pants','shirt']);
  });
  it('excludes exact 7/14/30-day boundaries, includes nearer past/future dates and honours Off',()=>{
    for(const days of [7,14,30]){
      const candidate='2026-04-30';
      const before=(distance:number)=>new Date(Date.parse(candidate+'T00:00:00Z')-distance*86400000).toISOString().slice(0,10);
      const after=(distance:number)=>new Date(Date.parse(candidate+'T00:00:00Z')+distance*86400000).toISOString().slice(0,10);
      expect(isWithinRepeatWindow(before(days),candidate,days)).toBe(false);
      expect(isWithinRepeatWindow(before(days-1),candidate,days)).toBe(true);
      expect(isWithinRepeatWindow(after(days),candidate,days)).toBe(false);
      expect(isWithinRepeatWindow(after(days-1),candidate,days)).toBe(true);
      expect(isWithinRepeatWindow(candidate,candidate,days)).toBe(true);
    }
    expect(isWithinRepeatWindow('2026-04-30','2026-04-30',0)).toBe(false);
  });
  it('rejects invalid calendar dates and nonfinite/disabled windows',()=>{
    for(const value of ['0000-01-01','2026-02-29','2026-04-31','2026-4-01','2026-04-01T00:00:00Z','invalid']){
      expect(isWithinRepeatWindow(value,'2026-04-01',30)).toBe(false);
      expect(isWithinRepeatWindow('2026-04-01',value,30)).toBe(false);
    }
    for(const days of [-1,0,Infinity,NaN])expect(isWithinRepeatWindow('2026-04-01','2026-04-01',days)).toBe(false);
    expect(isWithinRepeatWindow('2024-02-29','2024-03-01',7)).toBe(true);
  });
  it('uses the same calendar boundaries across Europe/Brussels and New York daylight-saving changes',()=>{
    const source=new URL('./outfit-rotation.ts',import.meta.url).href;
    const cases=[
      ['2026-03-22','2026-03-29',7,false],['2026-03-23','2026-03-29',7,true],
      ['2026-03-15','2026-03-29',14,false],['2026-02-27','2026-03-29',30,false],
      ['2026-10-18','2026-10-25',7,false],['2026-10-19','2026-10-25',7,true],
      ['2026-03-01','2026-03-08',7,false],['2026-03-02','2026-03-08',7,true],
      ['2026-02-22','2026-03-08',14,false],['2026-02-06','2026-03-08',30,false],
      ['2026-10-25','2026-11-01',7,false],['2026-10-26','2026-11-01',7,true],
    ];
    // Separate Node environments make the DST regression meaningful even
    // when the main test runner itself runs in UTC. No timezone library needed.
    const script='const {isWithinRepeatWindow}=await import('+JSON.stringify(source)+');process.stdout.write(JSON.stringify('+JSON.stringify(cases)+'.map(([a,b,d])=>isWithinRepeatWindow(a,b,d))));';
    for(const zone of ['Europe/Brussels','America/New_York']){
      const result=execFileSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',script],{
        env:{...process.env,TZ:zone},encoding:'utf8',
      });
      expect(JSON.parse(result)).toEqual(cases.map(value=>value[3]));
    }
  });
  it('filters only explicit outfit records and sorts copies without changing history',()=>{
    const rows=[{item_ids:['a'],worn_on:'2026-12-01',created_at:'2026-12-01T12:00:00Z'},
      {item_ids:['b'],worn_on:'2026-12-07',created_at:'2026-12-07T10:00:00Z'},
      {item_ids:['c'],worn_on:'2026-12-07',created_at:'2026-12-07T11:00:00Z'}];
    const before=structuredClone(rows);
    expect(filterRecentOutfits(rows,'2026-12-07',7)).toEqual(rows);
    expect(filterRecentOutfits(rows,'2026-12-07',0)).toEqual([]);
    expect(sortWearHistory(rows).map(row=>row.item_ids[0])).toEqual(['c','b','a']);
    expect(rows).toEqual(before);
  });
});
