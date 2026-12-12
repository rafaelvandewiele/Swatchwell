import {test,vi} from 'vitest';
import assert from 'node:assert/strict';
import type {ClothingItem} from '@swatchwell/shared';
import {generateOutfitPools,generateOutfits} from './generator';
import {buildTripOutfits,refreshTravelDay,type TripInput,type TravelPlan} from './travel';

// Hold harmony constant enough to isolate the shortlist and ranking logic.
const {score} = vi.hoisted(()=>({
  score:vi.fn((garments:{id:string}[])=>{
    const layers=garments.some(g=>['sweater','jacket'].includes(g.id));
    const specialist=garments.some(g=>['formal','trail'].includes(g.id));
    return {score:layers?85:specialist?89:90,rating:'good',recommendations:[]};
  })
}));
vi.mock('./index',()=>({analyzeOutfitHarmony:score,createOutfitHarmonyAnalyzer:()=>score}));

const piece=(id:string,category:ClothingItem['category'],name=id):ClothingItem=>({id,category,name,color:'#aaccee'});
const base=Array.from({length:60},(_,i)=>piece('shirt'+String(i).padStart(2,'0'),'shirt','Blue shirt')).concat(piece('pants','pants','Navy trousers'));
const coldWardrobe=[...base,piece('sweater','sweater'),piece('jacket','jacket')];
const activitiesWardrobe=[...base,piece('normal','shoes','Shoes'),piece('formal','shoes','Formal derby'),piece('trail','shoes','Trail sneaker')];
const input:TripInput={destination:'Paris',startDate:'2027-03-27',endDate:'2027-03-27',tripType:'city',activities:['Sightseeing'],dressCode:'Smart casual',weather:'winter'};

test('cold-weather combinations survive the 50-outfit shortlist',()=>{
  const days=buildTripOutfits(coldWardrobe,input);
  assert.equal(days.length,1);
  assert.ok(days[0].itemIds.includes('sweater'));
  assert.ok(days[0].itemIds.includes('jacket'));
});
test('different planned activities get context-specific shortlists',()=>{
  const days=buildTripOutfits(activitiesWardrobe,{...input,endDate:'2027-03-28',activities:['Business meetings','Hiking'],weather:''});
  assert.ok(days[0].itemIds.includes('formal'));
  assert.ok(days[1].itemIds.includes('trail'));
});
test('day refresh uses cold context too and keeps packed state',()=>{
  const plan:TravelPlan={id:'trip',input,days:[{date:input.startDate,activity:'Sightseeing',itemIds:['shirt00','pants']}],entries:[{itemId:'pants',packed:true},{itemId:'shirt00',packed:false}],essentials:[],createdAt:'2027-01-01',updatedAt:'2027-01-01'};
  const refreshed=refreshTravelDay(plan,0,coldWardrobe);
  assert.ok(refreshed);
  assert.ok(refreshed.days[0].itemIds.includes('sweater'));
  assert.ok(refreshed.days[0].itemIds.includes('jacket'));
  assert.equal(refreshed.entries.find(e=>e.itemId==='pants')?.packed,true);
  assert.deepEqual(plan.days[0].itemIds,['shirt00','pants']);
});
test('rank four contexts without recalculating harmony',()=>{
  score.mockClear();
  const result=generateOutfitPools(coldWardrobe,{limit:50},[()=>0,o=>o.items.length*10,()=>NaN,()=>0]);
  assert.equal(score.mock.calls.length,240);
  assert.equal(result.length,4);
  assert.ok(result.every(pool=>pool.length===50));
  assert.deepEqual(result[0],result[2]);
  assert.equal(result[1][0].score,85);
  assert.equal(result[1][0].items.length,4);
  assert.deepEqual(result[0],generateOutfits(coldWardrobe,{limit:50}));
});
test('each activity pool retains the original bounded candidate count',()=>{
  const large=[...base,...Array.from({length:100},(_,i)=>piece('accessory'+i,'accessory'))];
  score.mockClear();
  generateOutfitPools(large,{limit:50},[()=>0,()=>1]);
  assert.equal(score.mock.calls.length,5000);
});
test('empty wardrobes and required garments retain their behaviour',()=>{
  assert.deepEqual(generateOutfitPools([],{limit:50},[()=>0,()=>1]),[[],[]]);
  assert.deepEqual(generateOutfits(coldWardrobe,{requiredItemId:'missing'}),[]);
  assert.throws(()=>generateOutfits(coldWardrobe,{limit:51}),RangeError);
  assert.throws(()=>generateOutfitPools(coldWardrobe,{limit:1},[]),RangeError);
  assert.throws(()=>generateOutfitPools(coldWardrobe,{limit:1},Array(5).fill(()=>0)),RangeError);
  assert.ok(generateOutfits(coldWardrobe,{requiredItemId:'sweater'}).every(o=>o.items.some(i=>i.id==='sweater')));
});
