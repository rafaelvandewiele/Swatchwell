import {describe,expect,it} from 'vitest';
import {SHORTLIST_LIMIT,shortlistValues,toDraft,type ShoppingItem} from '@swatchwell/outfit-engine';
import {nextNativeShoppingStamp,readNativeShoppingEntry,readNativeShoppingList,resolveNativeShoppingDraft,sameNativeShoppingEntry,sameNativeShoppingItem,validateSavedNativeShopping} from './native-shopping-model';

const accountId='owner';
const item:ShoppingItem={name:'Oxford',category:'shirt',color:'#20334a',extraColors:['#ffffff','#aaaaaa'],pattern:'striped',brand:'Example',priceCents:12500};
const updatedAt='2026-12-07T12:00:00.123456+00:00';
const row={id:'candidate',user_id:accountId,...shortlistValues(item),updated_at:updatedAt};
const entry={id:row.id,item,updatedAt};

describe('native shopping shortlist snapshots',()=>{
  it('requires an owned, valid complete item and preserves its full timestamp',()=>{
    expect(readNativeShoppingEntry(row,accountId)).toEqual(entry);
    for(const value of [null,[],{...row,user_id:'other'},{...row,id:' '},{...row,name:' '},
      {...row,updated_at:null},{...row,updated_at:'2026-12-07'},
      {...row,updated_at:'2026-02-30T12:00:00Z'},{...row,updated_at:'2026-12-07T24:00:00Z'},
      {...row,updated_at:'2026-12-07T12:00:00.1234567Z'}]){
      expect(()=>readNativeShoppingEntry(value,accountId)).toThrow();
    }
    expect(()=>readNativeShoppingEntry(row,'')).toThrow();
  });
  it('requires exact counts for the displayed window while allowing over-limit existing accounts',()=>{
    expect(readNativeShoppingList([],0,accountId)).toEqual({shortlist:[],shortlistCount:0});
    expect(readNativeShoppingList([row],1,accountId)).toEqual({shortlist:[entry],shortlistCount:1});
    const many=Array.from({length:SHORTLIST_LIMIT},(_,i)=>({...row,id:'candidate-'+i}));
    expect(readNativeShoppingList(many,130,accountId)).toMatchObject({shortlistCount:130});
    expect(readNativeShoppingList(many,130,accountId).shortlist).toHaveLength(SHORTLIST_LIMIT);
    for(const [data,count] of [[null,0],[[],null],[[],undefined],[[],NaN],[[],-1],[[],0.5],
      [[row],0],[[row],2],[[row,row],2],[many.slice(1),130],[many.concat(row),130],
      [[row,{...row,id:'foreign',user_id:'other'}],2]] as const){
      expect(()=>readNativeShoppingList(data,count,accountId)).toThrow();
    }
  });
  it('compares all normalized item fields without mutating palette order',()=>{
    const reordered={...item,name:' Oxford ',brand:' Example ',extraColors:['#AAA','#FFF']};
    expect(sameNativeShoppingItem(item,reordered)).toBe(true);
    expect(reordered.extraColors).toEqual(['#AAA','#FFF']);
    expect(item.extraColors).toEqual(['#ffffff','#aaaaaa']);
    for(const changed of [{name:'Different'},{category:'pants' as const},{color:'#000000'},
      {extraColors:[]},{pattern:'solid' as const},{brand:'Another'},{priceCents:0},{priceCents:null}]){
      expect(sameNativeShoppingItem(item,{...item,...changed})).toBe(false);
    }
  });
  it('detects observed version changes at microsecond precision, including identical item values',()=>{
    expect(sameNativeShoppingEntry(entry,{...entry,updatedAt:'2026-12-07T13:00:00.123456+01:00'})).toBe(true);
    expect(sameNativeShoppingEntry(entry,{...entry,updatedAt:'2026-12-07T12:00:00.123457Z'})).toBe(false);
    expect(sameNativeShoppingEntry(entry,{...entry,id:'other'})).toBe(false);
    expect(sameNativeShoppingEntry(entry,{...entry,item:{...item,name:'Different'}})).toBe(false);
    expect(sameNativeShoppingEntry(entry,{...entry,updatedAt:'invalid'})).toBe(false);
    expect(sameNativeShoppingEntry(entry,undefined)).toBe(false);
    expect(sameNativeShoppingEntry(null,undefined)).toBe(true);
  });
  it('advances native versions despite a slow device clock or repeated same-millisecond edits',()=>{
    const first=nextNativeShoppingStamp(updatedAt,Date.parse('2026-12-06T12:00:00Z'));
    expect(first).toBe('2026-12-07T12:00:00.124Z');
    expect(nextNativeShoppingStamp(first,Date.parse(first))).toBe('2026-12-07T12:00:00.125Z');
    expect(nextNativeShoppingStamp(updatedAt,Date.parse('2026-12-08T12:00:00Z'))).toBe('2026-12-08T12:00:00.000Z');
    expect(()=>nextNativeShoppingStamp('invalid')).toThrow();
    expect(()=>nextNativeShoppingStamp(updatedAt,NaN)).toThrow();
  });
  it('requires exact save acknowledgements, including the requested advanced update timestamp',()=>{
    const stamp='2026-12-07T12:00:00.124Z';
    const saved={...row,updated_at:'2026-12-07T12:00:00.124+00:00'};
    expect(validateSavedNativeShopping(saved,accountId,item,entry,stamp).updatedAt).toBe(saved.updated_at);
    expect(validateSavedNativeShopping({...row,id:'new'},accountId,item,null,null).id).toBe('new');
    for(const bad of [{...saved,id:'other'},{...saved,user_id:'other'},{...saved,name:'Different'},
      {...saved,updated_at:updatedAt},{...saved,updated_at:'2026-12-07T12:00:00.124001Z'}]){
      expect(()=>validateSavedNativeShopping(bad,accountId,item,entry,stamp)).toThrow();
    }
  });
});

describe('native shopping pending colour validation',()=>{
  it('includes an uncommitted valid extra colour and leaves the original draft unchanged',()=>{
    const draft=toDraft(item);
    expect(resolveNativeShoppingDraft(draft,'  #123  ')?.extraColors).toEqual([...item.extraColors,'#112233']);
    expect(resolveNativeShoppingDraft(draft,'  ')).toEqual(item);
    expect(draft.extraColors).toEqual(item.extraColors);
  });
  it('accepts duplicate main/extra colours at the limit and rejects a genuinely sixth colour',()=>{
    const full={...item,extraColors:['#111111','#222222','#333333','#444444','#555555']};
    const draft=toDraft(full);
    expect(resolveNativeShoppingDraft(draft,'#20334A')).toEqual(full);
    expect(resolveNativeShoppingDraft(draft,'#111')).toEqual(full);
    expect(resolveNativeShoppingDraft(draft,'#666')).toBeNull();
  });
  it('rejects invalid pending input and invalid draft fields instead of silently ignoring them',()=>{
    const draft=toDraft(item);
    expect(resolveNativeShoppingDraft(draft,'#12')).toBeNull();
    expect(resolveNativeShoppingDraft(draft,'red')).toBeNull();
    expect(resolveNativeShoppingDraft({...draft,price:'1.234'},'#fff')).toBeNull();
    expect(resolveNativeShoppingDraft({...draft,name:' '},'#fff')).toBeNull();
  });
});
