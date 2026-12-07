import {describe,expect,it} from 'vitest';
import type {ClothingItem} from '@swatchwell/shared';
import {checkShoppingItem,generateOutfits,isBaseTop,type ShoppingItem} from './index';

const top:ClothingItem={id:'shirt',name:'Oxford',category:'shirt',color:'#20334a'};
const pants:ClothingItem={id:'pants',name:'Trousers',category:'pants',color:'#ccbbaa'};
const candidate:ShoppingItem={name:'Proposed piece',category:'jacket',color:'#20334a',extraColors:[],pattern:'solid',brand:'',priceCents:null};
const baseKey=(items:ClothingItem[])=>items.filter(item=>isBaseTop(item)||item.category==='pants').map(item=>item.id).sort().join('|');

describe('shared shopping recommendations',()=>{
  it.each(['jacket','accessory'] as const)('includes a proposed %s without requiring owned knitwear or shoes',category=>{
    const owned=[top,pants];
    const result=checkShoppingItem(owned,{...candidate,category});
    expect(result.outfits).toHaveLength(1);
    expect(result.missingBasics).toEqual([]);
    expect(result.categoryGap).toBe(true);
    expect(result.outfits[0].items.map(item=>item.id).sort()).toEqual([top.id,pants.id,result.candidate.id].sort());
    expect(result.outfits[0].items.filter(item=>item.id===result.candidate.id)).toHaveLength(1);
  });
  it('limits previews to six and prefers different base combinations',()=>{
    const owned=[...Array.from({length:4},(_,i)=>({...top,id:'top-'+i})),...Array.from({length:4},(_,i)=>({...pants,id:'pants-'+i}))];
    const result=checkShoppingItem(owned,candidate);
    expect(result.outfits).toHaveLength(6);
    expect(new Set(result.outfits.map(outfit=>baseKey(outfit.items))).size).toBe(6);
    expect(result.outfits.every(outfit=>outfit.items.some(item=>item.id===result.candidate.id))).toBe(true);
  });
  it('fills remaining previews with distinct layered choices when one base combination is available',()=>{
    const owned:ClothingItem[]=[top,pants,
      {id:'knit-1',name:'Grey knitwear',category:'sweater',color:'#888888'},
      {id:'knit-2',name:'Navy knitwear',category:'sweater',color:'#20334a'},
      {id:'shoes-1',name:'Brown loafers',category:'shoes',color:'#654321'},
      {id:'shoes-2',name:'Black loafers',category:'shoes',color:'#222222'},
    ];
    const result=checkShoppingItem(owned,candidate);
    expect(result.outfits).toHaveLength(6);
    expect(new Set(result.outfits.map(outfit=>baseKey(outfit.items))).size).toBe(1);
    expect(new Set(result.outfits.map(outfit=>outfit.id)).size).toBe(6);
  });
  it('preserves owned garments and candidate input while normalizing a detached preview',()=>{
    const owned:ClothingItem[]=[{...top,id:'shopping-preview',extraColors:['#fff']},{...pants,id:'shopping-preview-new'}];
    const proposed={...candidate,name:'  New jacket  ',extraColors:['#FFFFFF','#ffffff','#20334a'],brand:'  Example  ',priceCents:2995};
    const before=structuredClone({owned,proposed});
    const result=checkShoppingItem(owned,proposed);
    expect({owned,proposed}).toEqual(before);
    expect(result.ownedCount).toBe(2);
    expect(result.candidate).toMatchObject({id:'shopping-preview-new-new',name:'New jacket',extraColors:['#ffffff']});
    expect(result.candidate.extraColors).not.toBe(proposed.extraColors);
    for(const outfit of result.outfits){
      expect(outfit.items.filter(item=>item.id!==result.candidate.id).every(item=>owned.some(piece=>piece.id===item.id))).toBe(true);
    }
  });
  it('preserves the shared generator seasonal scores and ignores price and brand in matching',()=>{
    const owned=[top,pants];
    const first=checkShoppingItem(owned,candidate,'winter');
    const second=checkShoppingItem(owned,{...candidate,brand:'Different brand',priceCents:100000000},'winter');
    expect(second.outfits).toEqual(first.outfits);
    const generated=generateOutfits([...owned,first.candidate],{requiredItemId:first.candidate.id,limit:30,season:'winter'});
    for(const outfit of first.outfits){
      const expected=generated.find(item=>item.id===outfit.id);
      expect(outfit.score).toBe(expected?.score);
      expect(outfit.harmony).toEqual(expected?.harmony);
    }
  });
});
