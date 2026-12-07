import {afterEach,describe,expect,it,vi} from 'vitest';
import type {ClothingItem} from '@swatchwell/shared';
import {addPackingGarment,createTravelPlan,inclusiveTripDays,regenerateTravelPlan,removePackingGarment,sanitizeTravelPlanForWardrobe,type TripInput} from './index';

const id='02b261d7-c419-4bac-9dc8-9744cc2a1779';
const input:TripInput={destination:'Paris',startDate:'2027-03-27',endDate:'2027-03-29',tripType:'city',activities:['Sightseeing','Dining'],dressCode:'Smart casual',weather:'12–18°C'};
const wardrobe:ClothingItem[]=[
  {id:'shirt',name:'Blue shirt',category:'shirt',color:'#aaccee'},
  {id:'tee',name:'White T-shirt',category:'tshirt',color:'#ffffff'},
  {id:'pants',name:'Navy trousers',category:'pants',color:'#112244'},
  {id:'shoes',name:'Brown shoes',category:'shoes',color:'#654321'},
  {id:'knit',name:'Grey sweater',category:'sweater',color:'#777777'},
];
afterEach(()=>vi.unstubAllGlobals());

describe('shared travel engine on both platforms',()=>{
  it('creates a plan with the injected ID factory when browser Crypto is absent',()=>{
    vi.stubGlobal('crypto',undefined);
    const createId=vi.fn(()=>id);
    const plan=createTravelPlan(input,wardrobe,'summer',createId);
    expect(createId).toHaveBeenCalledTimes(1);
    expect(plan.id).toBe(id);
    expect(plan.days.map(day=>day.date)).toEqual(['2027-03-27','2027-03-28','2027-03-29']);
    expect(plan.days.map(day=>day.activity)).toEqual(['Sightseeing','Dining','Sightseeing']);
    expect(plan.entries.every(entry=>wardrobe.some(item=>item.id===entry.itemId))).toBe(true);
  });
  it('preserves the existing web default and never allocates an ID for an invalid trip',()=>{
    const browserId=vi.fn(()=>id);
    vi.stubGlobal('crypto',{randomUUID:browserId});
    expect(createTravelPlan(input,wardrobe).id).toBe(id);
    expect(browserId).toHaveBeenCalledTimes(1);
    const createId=vi.fn(()=>id);
    expect(()=>createTravelPlan({...input,destination:' '},wardrobe,undefined,createId)).toThrow('destination');
    expect(()=>createTravelPlan({...input,endDate:'2027-05-01'},wardrobe,undefined,createId)).toThrow('31');
    expect(createId).not.toHaveBeenCalled();
  });
  it('propagates native UUID failure without falling back to browser Crypto',()=>{
    const browserId=vi.fn(()=>id);
    vi.stubGlobal('crypto',{randomUUID:browserId});
    expect(()=>createTravelPlan(input,wardrobe,undefined,()=>{throw new Error('Secure ID unavailable');})).toThrow('Secure ID unavailable');
    expect(browserId).not.toHaveBeenCalled();
  });
  it('keeps inclusive calendar days across month and year boundaries',()=>{
    expect(inclusiveTripDays('2028-02-28','2028-03-01')).toEqual(['2028-02-28','2028-02-29','2028-03-01']);
    expect(inclusiveTripDays('2026-12-31','2027-01-02')).toEqual(['2026-12-31','2027-01-01','2027-01-02']);
  });
  it('keeps manual extras and packed flags without mutating the source plan or wardrobe',()=>{
    const plan=createTravelPlan(input,wardrobe,undefined,()=>id);
    const extra:ClothingItem={id:'extra',name:'Travel scarf',category:'accessory',color:'#444444'};
    const owned=[...wardrobe,extra];
    const source=structuredClone({plan,owned,input});
    const added=addPackingGarment(plan,extra.id,new Set(owned.map(item=>item.id)));
    expect(added.days).toEqual(plan.days);
    expect(added.extraItemIds).toEqual([extra.id]);
    const packed={...added,entries:added.entries.map(entry=>entry.itemId===extra.id?{...entry,packed:true}:entry)};
    const regenerated=regenerateTravelPlan(packed,owned);
    expect(regenerated.extraItemIds).toContain(extra.id);
    expect(regenerated.entries.find(entry=>entry.itemId===extra.id)?.packed).toBe(true);
    const removed=removePackingGarment(packed,extra.id);
    expect(removed.entries.some(entry=>entry.itemId===extra.id)).toBe(false);
    expect(removed.days).toEqual(plan.days);
    expect({plan,owned,input}).toEqual(source);
  });
  it('sanitizes deleted garments into a separate view without changing stored timestamps or source data',()=>{
    const plan=createTravelPlan(input,wardrobe,undefined,()=>id);
    const source=structuredClone(plan);
    const clean=sanitizeTravelPlanForWardrobe(plan,new Set(wardrobe.filter(item=>item.id!=='pants').map(item=>item.id)));
    expect(clean.entries.some(entry=>entry.itemId==='pants')).toBe(false);
    expect(clean.days.every(day=>!day.itemIds.includes('pants'))).toBe(true);
    expect(clean.createdAt).toBe(plan.createdAt);
    expect(clean.updatedAt).toBe(plan.updatedAt);
    expect(plan).toEqual(source);
  });
});
