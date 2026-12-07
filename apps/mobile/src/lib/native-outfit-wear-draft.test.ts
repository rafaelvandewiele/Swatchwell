import {describe,expect,it} from 'vitest';
import {seedNativeOutfitWearInput} from './native-outfit-wear-draft';

const wornOn='2026-01-02';
const items=[{id:'shirt',name:'Oxford'},{id:'pants',name:'Trousers'}];
describe('outfit result wear draft',()=>{
  it('deduplicates owned pieces in order and returns detached identifiers',()=>{
    const seed=seedNativeOutfitWearInput([...items,items[0]],items,wornOn);
    expect(seed).toEqual({wornOn,name:'Oxford + Trousers',itemIds:['shirt','pants']});
    seed!.itemIds.push('changed');
    expect(items.map(item=>item.id)).toEqual(['shirt','pants']);
    expect(seedNativeOutfitWearInput(items,items,wornOn)?.itemIds).toEqual(['shirt','pants']);
  });
  it('refuses missing, foreign, malformed and oversized selections and invalid dates',()=>{
    const many=Array.from({length:65},(_,index)=>({id:'piece-'+index,name:'Piece'}));
    for(const selection of [[],[{id:'foreign',name:'Other'}],[{id:'../shirt',name:'Unsafe'}],[{id:'',name:'Blank'}],many]){
      expect(seedNativeOutfitWearInput(selection,[...items,...many],wornOn)).toBeNull();
    }
    expect(seedNativeOutfitWearInput(many.slice(0,64),many,wornOn)?.itemIds).toHaveLength(64);
    expect(seedNativeOutfitWearInput([{id:'shirt',name:null as unknown as string}],items,wornOn)).toBeNull();
    expect(seedNativeOutfitWearInput(items,items,'2026-02-30')).toBeNull();
    expect(seedNativeOutfitWearInput(items,items,'9999-12-31')).toBeNull();
  });
  it('removes control characters and keeps an optional single-line name',()=>{
    expect(seedNativeOutfitWearInput([{id:'shirt',name:'  Oxford\n\tblue\u0000\u007f  '}],items,wornOn)?.name).toBe('Oxford blue');
    expect(seedNativeOutfitWearInput([{id:'shirt',name:'\n\t\u0000'}],items,wornOn)?.name).toBe('');
  });
  it('bounds joined UTF-16 names without a dangling high surrogate',()=>{
    const seed=seedNativeOutfitWearInput([{id:'shirt',name:'x'.repeat(1999)+'👕 long'},items[1]],items,wornOn);
    expect(seed?.name).toBe('x'.repeat(1999));
    const long=seedNativeOutfitWearInput([{id:'shirt',name:'x'.repeat(2001)},items[1]],items,wornOn);
    expect(long?.name).toHaveLength(2000);
  });
});
