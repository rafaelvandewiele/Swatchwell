import {describe,expect,it} from 'vitest';
import {normalizeNativeWardrobe} from './native-style-data';
import {nextNativeRotationStamp,readNativeGarmentStatus,readNativeGarmentStatusPage,readNativeRotationSetting,
  sameNativeGarmentStatus,sameNativeRotationSetting,validateNativeRotationSnapshot,type NativeRotationSnapshot} from './native-rotation-model';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(900),stamp='2026-12-07T12:00:00.123456+00:00';
const row=(n=1)=>({id:id(n),user_id:owner,item_id:'piece-'+n,status:'laundry',updated_at:stamp});
const setting=()=>({user_id:owner,repeat_days:7,updated_at:stamp});
const snapshot=():NativeRotationSnapshot=>({accountId:owner,statuses:[readNativeGarmentStatus(row(),owner)],
  setting:readNativeRotationSetting(setting(),owner),repeatDays:7,wardrobe:normalizeNativeWardrobe([]),photos:{}});

describe('native rotation row boundaries',()=>{
  it('preserves complete orphan and historical string references while validating identity, status and timestamps',()=>{
    expect(readNativeGarmentStatus({...row(),item_id:''},owner).itemId).toBe('');
    expect(readNativeGarmentStatus({...row(),item_id:'deleted-piece'},owner).itemId).toBe('deleted-piece');
    for(const changed of [{user_id:id(901)},{id:'invalid'},{item_id:null},{status:'missing'},{updated_at:'2026-02-30T12:00:00Z'},
      {updated_at:'2026-12-07T24:00:00Z'},{updated_at:'2026-12-07'},{updated_at:'0000-01-01T00:00:00Z'},{updated_at:stamp.replace('123456','1234567')}]){
      expect(()=>readNativeGarmentStatus({...row(),...changed},owner)).toThrow();
    }
  });
  it('defaults only a confirmed missing setting, never an invalid or foreign row',()=>{
    expect(readNativeRotationSetting(null,owner)).toBeNull();
    for(const value of [undefined,{}, {...setting(),user_id:id(901)},{...setting(),repeat_days:1},{...setting(),repeat_days:'7'},
      {...setting(),updated_at:'invalid'}])expect(()=>readNativeRotationSetting(value,owner)).toThrow();
    for(const repeat_days of [0,7,14,30])expect(readNativeRotationSetting({...setting(),repeat_days},owner)?.repeatDays).toBe(repeat_days);
  });
  it('compares the complete row and microsecond timestamps without depending on timezone formatting',()=>{
    const saved=readNativeGarmentStatus(row(),owner),preference=readNativeRotationSetting(setting(),owner)!;
    expect(sameNativeGarmentStatus(saved,{...saved,updatedAt:'2026-12-07T13:00:00.123456+01:00'})).toBe(true);
    expect(sameNativeGarmentStatus(null,undefined)).toBe(true);
    for(const changed of [{id:id(2)},{userId:id(901)},{itemId:'other'},{status:'repair' as const},{updatedAt:'2026-12-07T12:00:00.123457Z'}]){
      expect(sameNativeGarmentStatus(saved,{...saved,...changed})).toBe(false);
    }
    expect(sameNativeRotationSetting(preference,{...preference,updatedAt:'2026-12-07T12:00:00.123456Z'})).toBe(true);
    expect(sameNativeRotationSetting(preference,{...preference,repeatDays:14})).toBe(false);
    expect(sameNativeRotationSetting(null,undefined)).toBe(true);
    expect(sameNativeRotationSetting(preference,null)).toBe(false);
  });
  it('advances native timestamps past a microsecond baseline even with an older device clock',()=>{
    expect(nextNativeRotationStamp(stamp,0)).toBe('2026-12-07T12:00:00.124Z');
    expect(nextNativeRotationStamp(null,Date.parse('2026-12-08T00:00:00Z'))).toBe('2026-12-08T00:00:00.000Z');
    expect(()=>nextNativeRotationStamp('invalid',0)).toThrow();
    expect(()=>nextNativeRotationStamp(null,Number.NaN)).toThrow();
  });
});

describe('complete availability snapshots',()=>{
  it('requires stable ascending UUID pages and exact remaining counts without changing input rows',()=>{
    const source=Array.from({length:100},(_,i)=>row(i+1)),before=structuredClone(source);
    const first=readNativeGarmentStatusPage(source,102,owner,null,null);
    expect(first).toMatchObject({remaining:2,nextAfterId:id(100)});
    expect(readNativeGarmentStatusPage([row(101),row(102)],2,owner,id(100),2)).toMatchObject({remaining:0,nextAfterId:null});
    expect(readNativeGarmentStatusPage([],0,owner,null,null).rows).toEqual([]);
    expect(source).toEqual(before);
    for(const args of [
      [[row()],2,null,null],[[row()],null,null,null],[[row(2),row(1)],2,null,null],[[row(),row()],2,null,null],
      [[row(101)],1,id(100),2],[[row(100)],1,id(100),1],[[],0,id(100),0],[[row()],1,null,1],
    ] as const){expect(()=>readNativeGarmentStatusPage(args[0],args[1],owner,args[2],args[3])).toThrow();}
  });
  it('rejects foreign, duplicate or internally inconsistent mutation baselines',()=>{
    const original=snapshot();
    expect(()=>validateNativeRotationSnapshot(original,owner)).not.toThrow();
    for(const changed of [{accountId:id(901)},{repeatDays:14 as const},{setting:undefined},
      {statuses:[original.statuses[0],{...original.statuses[0],id:id(2)}]},
      {statuses:[{...original.statuses[0],userId:id(901)}]},{statuses:[{...original.statuses[0],updatedAt:'bad'}]}]){
      expect(()=>validateNativeRotationSnapshot({...original,...changed} as NativeRotationSnapshot,owner)).toThrow();
    }
  });
});
