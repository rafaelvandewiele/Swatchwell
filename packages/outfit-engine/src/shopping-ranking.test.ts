import {test,vi} from 'vitest';
import assert from 'node:assert/strict';
import type {ClothingItem} from '@swatchwell/shared';
import {generateOutfits,isBaseTop,type OutfitRecommendation} from './generator';
import {checkShoppingItem,type ShoppingItem} from './shopping-check';

const {score}=vi.hoisted(()=>({
  score:vi.fn((garments:{id:string}[])=>({
    score:garments.some(g=>g.id==='pants-0')?90:88,rating:'good',recommendations:[]
  }))
}));
vi.mock('./index',()=>({analyzeOutfitHarmony:score,createOutfitHarmonyAnalyzer:()=>score}));

const item=(id:string,category:ClothingItem['category']):ClothingItem=>({id,category,name:id,color:'#aaccee'});
const top=item('shirt','shirt');
const bottoms=Array.from({length:6},(_,i)=>item('pants-'+i,'pants'));
const jacket:ShoppingItem={name:'Candidate jacket',category:'jacket',color:'#aaccee',extraColors:[],pattern:'solid',brand:'',priceCents:null};
const baseKey=(o:OutfitRecommendation)=>JSON.stringify(o.items.filter(i=>isBaseTop(i)||i.category==='pants').map(i=>i.id).sort());
const uniqueBases=(outfits:OutfitRecommendation[])=>new Set(outfits.map(baseKey)).size;
const accessories=(n:number)=>Array.from({length:n},(_,i)=>item('accessory-'+i,'accessory'));
const knitwear=(n:number)=>Array.from({length:n},(_,i)=>item('knit-'+i,'sweater'));

test('shopping previews retain six different base combinations before the shortlist cutoff',()=>{
  const owned=[top,...bottoms,...accessories(40)];
  const result=checkShoppingItem(owned,jacket);
  assert.equal(result.outfits.length,6);
  assert.equal(uniqueBases(result.outfits),6);
  assert.equal(result.outfits[0].score,90);
  assert.ok(result.outfits.every(o=>o.items.filter(i=>i.id===result.candidate.id).length===1));
});
test('large wardrobe samples all six base combinations before spending the full candidate cap',()=>{
  score.mockClear();
  const owned=[top,...bottoms,...accessories(80),...knitwear(80)];
  const result=checkShoppingItem(owned,jacket);
  assert.equal(score.mock.calls.length,5000);
  assert.equal(uniqueBases(result.outfits),6);
  assert.ok(result.outfits.every(o=>o.items.some(i=>i.id===result.candidate.id)));
});
test('when only one base pair exists, fill with the highest ranked distinct outfits',()=>{
  const owned=[top,bottoms[0],...accessories(12)],result=checkShoppingItem(owned,jacket);
  const ordinary=generateOutfits([...owned,result.candidate],{requiredItemId:result.candidate.id,limit:6});
  assert.deepEqual(result.outfits,ordinary);
  assert.equal(uniqueBases(result.outfits),1);
  assert.equal(new Set(result.outfits.map(o=>o.id)).size,6);
});
test('fewer than six base pairs still fill previews without repeats or score changes',()=>{
  const owned=[top,...bottoms.slice(0,3),...accessories(8)],result=checkShoppingItem(owned,jacket);
  assert.equal(result.outfits.length,6);
  assert.equal(uniqueBases(result.outfits),3);
  assert.equal(uniqueBases(result.outfits.slice(0,3)),3);
  const ordinary=generateOutfits([...owned,result.candidate],{requiredItemId:result.candidate.id,limit:50});
  for(const outfit of result.outfits)assert.deepEqual(outfit,ordinary.find(o=>o.id===outfit.id));
});
test('ordinary ranking is unchanged unless explicitly requested',()=>{
  const owned=[top,...bottoms,...accessories(40)];
  const ordinary=generateOutfits(owned,{limit:6});
  assert.equal(uniqueBases(ordinary),1);
  assert.ok(ordinary.every(o=>o.score===90));
  assert.deepEqual(ordinary,generateOutfits(owned,{limit:6,preferDistinctBasePairs:false}));
});
test('preview never mutates owned data or includes fabricated garments and handles missing basics',()=>{
  const owned=[top,...bottoms,...accessories(4)],copy=structuredClone(owned),draft=structuredClone(jacket);
  const result=checkShoppingItem(owned,draft);
  assert.deepEqual(owned,copy);
  assert.deepEqual(draft,jacket);
  assert.ok(result.outfits.every(o=>o.items.every(i=>i.id===result.candidate.id||owned.some(x=>x.id===i.id))));
  const empty=checkShoppingItem([],jacket);
  assert.deepEqual(empty.outfits,[]);
  assert.deepEqual(empty.missingBasics,['top','pants']);
});
