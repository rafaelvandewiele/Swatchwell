import {test,vi} from 'vitest';
import assert from 'node:assert/strict';
import type {ClothingItem} from '@swatchwell/shared';
import {generateOutfitPools,generateOutfits} from './generator';
import {buildTripOutfits,refreshTravelDay,createTravelPlan,type TripInput} from './travel';

// Controlled harmony keeps the regressions about candidate coverage, not
// accidental changes in a colour compatibility score.
const {evaluated,score}=vi.hoisted(()=>{
  const evaluated:string[][]=[];
  const score=vi.fn((garments:{id:string}[])=>{
    const ids=garments.map(g=>g.id);evaluated.push(ids);
    return {score:ids.some(id=>id==='sweater'||id==='jacket')?85:ids.some(id=>id==='formal'||id==='trail')?89:90,rating:'good',recommendations:[]};
  });
  return {evaluated,score};
});
vi.mock('./index',()=>({analyzeOutfitHarmony:score,createOutfitHarmonyAnalyzer:()=>score}));

const piece=(id:string,category:ClothingItem['category'],name=id):ClothingItem=>({id,category,name,color:'#aaccee'});
const base=Array.from({length:60},(_,i)=>piece('shirt'+String(i).padStart(2,'0'),'shirt','Blue shirt')).concat(piece('pants','pants','Navy trousers'));
const accessories=Array.from({length:100},(_,i)=>piece('accessory'+i,'accessory'));
const coldWardrobe=[...base,piece('sweater','sweater'),piece('jacket','jacket'),...accessories];
const shoeWardrobe=[...base,piece('normal','shoes','Shoes'),piece('formal','shoes','Formal derby'),piece('trail','shoes','Trail sneaker'),...accessories];
const input:TripInput={destination:'Paris',startDate:'2027-03-27',endDate:'2027-03-27',tripType:'city',activities:['Sightseeing'],dressCode:'Smart casual',weather:'winter'};
const layered=(ids:string[])=>ids.includes('sweater')&&ids.includes('jacket');

test('cold and warm trips evaluate both layered and unlayered outfits under the candidate cap',()=>{
  evaluated.length=0;
  const cold=buildTripOutfits(coldWardrobe,input);
  assert.equal(evaluated.length,5000);
  assert.ok(layered(cold[0].itemIds));
  assert.ok(evaluated.some(ids=>ids.includes('sweater')&&!ids.includes('jacket')));
  assert.ok(evaluated.some(ids=>ids.includes('jacket')&&!ids.includes('sweater')));
  assert.ok(evaluated.some(ids=>!ids.includes('jacket')&&!ids.includes('sweater')));
  evaluated.length=0;
  const warm=buildTripOutfits(coldWardrobe,{...input,weather:'30°C'});
  assert.equal(evaluated.length,5000);
  assert.ok(!warm[0].itemIds.includes('sweater')&&!warm[0].itemIds.includes('jacket'));
});
test('later shoe options remain eligible for distinct activities in a capped wardrobe',()=>{
  evaluated.length=0;
  const days=buildTripOutfits(shoeWardrobe,{...input,endDate:'2027-03-28',activities:['Business meetings','Hiking'],weather:''});
  assert.equal(evaluated.length,5000);
  assert.ok(days[0].itemIds.includes('formal'));
  assert.ok(days[1].itemIds.includes('trail'));
});
test('day refresh preserves packed entries while finding a layered candidate',()=>{
  const plan=createTravelPlan({...input,weather:''},base,undefined,()=> 'trip');
  plan.input={...input};
  plan.entries=plan.entries.map(e=>({...e,packed:e.itemId==='pants'}));
  const before=structuredClone(plan);
  evaluated.length=0;
  const refreshed=refreshTravelDay(plan,0,coldWardrobe);
  assert.equal(evaluated.length,5000);
  assert.ok(refreshed&&layered(refreshed.days[0].itemIds));
  assert.equal(refreshed.entries.find(e=>e.itemId==='pants')?.packed,true);
  assert.deepEqual(plan,before);
});
test('coverage traversal enumerates exactly the same set below the cap',()=>{
  const small=[base[0],base[1],base.at(-1)!,piece('pants2','pants'),piece('normal','shoes'),piece('trail','shoes'),piece('sweater','sweater'),piece('jacket','jacket'),accessories[0]];
  const plain=generateOutfits(small,{limit:50});
  const covered=generateOutfits(small,{limit:50,coverLayerCombinations:true});
  assert.equal(plain.length,50);assert.deepEqual(covered,plain);
  for(const options of [{includeJackets:false},{includeAccessories:false},{requireCompleteLayers:true},{requiredItemId:'jacket'},{requiredItemId:'sweater'},{requiredItemId:'accessory0'},{requiredItemId:'trail'}]){
    const a=generateOutfits(small,{...options,limit:50});
    const b=generateOutfits(small,{...options,limit:50,coverLayerCombinations:true});
    assert.deepEqual(b,a);
  }
});
test('bounded coverage is deterministic and one shared evaluation serves four contexts',()=>{
  const before=structuredClone(coldWardrobe);
  evaluated.length=0;
  const opts={limit:50,coverLayerCombinations:true};
  const bonuses=[()=>0,(o:{items:ClothingItem[]})=>o.items.length*10,(o:{items:ClothingItem[]})=>-o.items.length*10,()=>NaN];
  const pools=generateOutfitPools(coldWardrobe,opts,bonuses);
  assert.equal(evaluated.length,5000);
  assert.equal(new Set(evaluated.map(ids=>JSON.stringify([...ids].sort()))).size,5000);
  assert.ok(layered(pools[1][0].items.map(i=>i.id)));
  assert.ok(pools.every(pool=>pool.length===50));
  assert.deepEqual(pools[0],pools[3]);
  assert.deepEqual(coldWardrobe,before);
  const rerun=generateOutfitPools(coldWardrobe,opts,bonuses);assert.deepEqual(rerun,pools);
});
test('default and shopping candidate order remain unchanged',()=>{
  evaluated.length=0;
  const plain=generateOutfits(coldWardrobe,{limit:6});
  assert.equal(evaluated.length,5000);assert.ok(plain.every(o=>!o.items.some(i=>i.id==='sweater'||i.id==='jacket')));
  const owned=[base[0],...Array.from({length:6},(_,i)=>piece('pants-'+i,'pants')),...accessories,piece('jacket','jacket')];
  const shopping=generateOutfits(owned,{limit:6,requiredItemId:'jacket',preferDistinctBasePairs:true});
  assert.equal(new Set(shopping.map(o=>o.items.find(i=>i.category==='pants')?.id)).size,6);
  assert.ok(shopping.every(o=>o.items.some(i=>i.id==='jacket')));
});
