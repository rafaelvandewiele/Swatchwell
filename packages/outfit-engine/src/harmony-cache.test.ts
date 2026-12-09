import {test} from 'vitest';
import assert from 'node:assert/strict';
import type {ClothingItem} from '@swatchwell/shared';
import type {ColorSeason} from '@swatchwell/color-engine';
import {analyzeOutfitHarmony,createOutfitHarmonyAnalyzer,type OutfitGarment} from './index';
import {createOutfitRecommendation,generateOutfitPools,generateOutfits} from './generator';
import {buildTripOutfits,type TripInput} from './travel';
import {checkShoppingItem,type ShoppingItem} from './shopping-check';

const palette=['#AACCEE','#20334a','#ccbbaa','#fff','#536477','#41444b','#85834a','#a66d43','#2449c6','#c88f9a','#f5ebd5','#222'];
const seasons: (ColorSeason|undefined)[]=[undefined,'spring','summer','autumn','winter'];
const piece=(id:string,category:ClothingItem['category'],index:number):ClothingItem=>({id,name:category+' '+id,category,color:palette[index%palette.length],extraColors:[palette[(index+3)%palette.length],palette[(index+5)%palette.length]],pattern:index%3===0?'striped':'solid'});
const wardrobe=[...Array.from({length:3},(_,i)=>piece('shirt-'+i,'shirt',i)),...Array.from({length:3},(_,i)=>piece('pants-'+i,'pants',i+3)),piece('shoe','shoes',6),piece('knit','sweater',7),piece('jacket','jacket',8),piece('accessory','accessory',9)];
const harmonyGarments=(items:ClothingItem[]):OutfitGarment[]=>items.map(({id,name,color,extraColors,pattern})=>({id,name,color,extraColors,pattern}));

test('cached harmony is exactly equivalent to direct harmony for every season and ordered palette',()=>{
  const analyze=createOutfitHarmonyAnalyzer();
  for(const season of seasons){
    for(let i=0;i<palette.length;i++)for(let j=0;j<palette.length;j++){
      const garments:OutfitGarment[]=[{id:'one',name:'One',color:palette[i],extraColors:[palette[(i+2)%palette.length],palette[i]],pattern:'checked'},{id:'two',name:'Two',color:palette[j],extraColors:[palette[(j+1)%palette.length]],pattern:j%2?'solid':'striped'}];
      const expected=analyzeOutfitHarmony(garments,season);
      assert.deepEqual(analyze(garments,season),expected);
      assert.deepEqual(analyze(garments,season),expected);
      const reversed=[...garments].reverse();
      assert.deepEqual(analyze(reversed,season),analyzeOutfitHarmony(reversed,season));
    }
  }
});
test('same IDs can change colours and patterns; cached results never retain mutable garments or explanations',()=>{
  const garments=harmonyGarments(wardrobe.slice(0,3));
  const analyze=createOutfitHarmonyAnalyzer();
  const before=structuredClone(garments);
  const first=analyze(garments,'winter');
  first.recommendations.push('modified');
  first.normalizedGarments[0].name='changed';
  first.normalizedGarments[0].extraColors!.push('#ffffff');
  assert.deepEqual(garments,before);
  assert.deepEqual(analyze(garments,'winter'),analyzeOutfitHarmony(garments,'winter'));
  const changed=structuredClone(garments);
  changed[0].color='#ff0000';changed[0].extraColors=['#abc','#111'];changed[1].pattern='checked';
  assert.deepEqual(analyze(changed,'winter'),analyzeOutfitHarmony(changed,'winter'));
  assert.deepEqual(analyze(changed,'autumn'),analyzeOutfitHarmony(changed,'autumn'));
});
test('normalization, duplicate colours and zero differences preserve exact direct calculations',()=>{
  const analyze=createOutfitHarmonyAnalyzer();
  const a=[{id:'a',name:'A',color:'#ABC',extraColors:['#abc','#ABC']},{id:'b',name:'B',color:'#aabbcc',extraColors:['#AABBCC']}];
  for(const season of seasons){
    assert.deepEqual(analyze(a,season),analyzeOutfitHarmony(a,season));
    assert.equal(analyze(a,season).averageColorDifference,0);
    const expanded=a.map(item=>({...item,color:'#aabbcc',extraColors:item.extraColors.map(()=> '#aabbcc')}));
    assert.deepEqual(analyze(expanded,season),analyzeOutfitHarmony(expanded,season));
  }
});
test('warm cache does not bypass input validation',()=>{
  const analyze=createOutfitHarmonyAnalyzer(),garments=harmonyGarments(wardrobe.slice(0,2));
  analyze(garments,'winter');
  assert.throws(()=>analyze([garments[0]],'winter'),RangeError);
  assert.throws(()=>analyze([garments[0],{...garments[1],id:garments[0].id}],'winter'),RangeError);
  assert.throws(()=>analyze([garments[0],{...garments[1],color:'invalid'}],'winter'),/Invalid HEX/);
  assert.throws(()=>analyze([garments[0],{...garments[1],extraColors:['invalid']}],'winter'),/Invalid HEX/);
});
test('generated recommendations match uncached reference scores, explanations and candidate identity',()=>{
  const original=structuredClone(wardrobe);
  for(const season of seasons){
    for(const options of [{},{preferDistinctBasePairs:true},{coverLayerCombinations:true},{requiredItemId:'jacket'},{requireCompleteLayers:true}]){
      const generated=generateOutfits(wardrobe,{...options,season,limit:10});
      for(const outfit of generated)assert.deepEqual(outfit,createOutfitRecommendation(outfit.items,season));
    }
    const pools=generateOutfitPools(wardrobe,{season,limit:10,coverLayerCombinations:true},[()=>0,o=>o.items.length*2]);
    assert.deepEqual(pools[0],generateOutfits(wardrobe,{season,limit:10,coverLayerCombinations:true}));
    for(const pool of pools)for(const outfit of pool)assert.deepEqual(outfit,createOutfitRecommendation(outfit.items,season));
  }
  assert.deepEqual(wardrobe,original);
});
test('real seasonal harmony works through shopping and travel without changing or inventing wardrobe items',()=>{
  const candidate:ShoppingItem={name:'Candidate jacket',category:'jacket',color:'#AACCEE',extraColors:['#fff'],pattern:'checked',brand:'',priceCents:null};
  const input:TripInput={destination:'Paris',startDate:'2027-03-27',endDate:'2027-03-29',tripType:'city',activities:['Business meetings','Hiking'],dressCode:'Smart casual',weather:'-8°C – -2°C'};
  const before=structuredClone({wardrobe,candidate,input});
  const shop=checkShoppingItem(wardrobe,candidate,'winter');
  assert.equal(shop.outfits.length,6);
  assert.equal(new Set(shop.outfits.map(o=>JSON.stringify(o.items.filter(i=>i.category==='shirt'||i.category==='pants').map(i=>i.id).sort()))).size,6);
  for(const outfit of shop.outfits){
    assert.deepEqual(outfit,createOutfitRecommendation(outfit.items,'winter'));
    assert.ok(outfit.items.some(i=>i.id===shop.candidate.id));
    assert.ok(outfit.items.every(i=>i.id===shop.candidate.id||wardrobe.some(g=>g.id===i.id)));
  }
  const days=buildTripOutfits(wardrobe,input,'winter');
  assert.equal(days.length,3);
  assert.ok(days.every(day=>day.itemIds.length>=2&&day.itemIds.every(id=>wardrobe.some(g=>g.id===id))));
  assert.deepEqual({wardrobe,candidate,input},before);
});
