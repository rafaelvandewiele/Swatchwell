import {describe,it,expect,vi} from 'vitest';
vi.mock('./supabase',()=>({supabase:null}));
import {parseGarmentWearPage,readWearRevision,validateWearMutation} from './native-wear-history';
const row={id:'a',item_id:'shirt',worn_on:'2026-12-07'};
describe('native wear-history protocol',()=>{
  it('requires a valid revision and calendar dates',()=>{
    expect(parseGarmentWearPage({status:'ok',revision:4,rows:[row],nextAfterId:null},4,null)).toEqual({revision:4,rows:[row],nextAfterId:null});
    expect(()=>readWearRevision({status:'ok',revision:-1})).toThrow();
    expect(()=>parseGarmentWearPage({status:'ok',revision:5,rows:[row],nextAfterId:null},4,null)).toThrow();
    expect(()=>parseGarmentWearPage({status:'ok',revision:4,rows:[{...row,worn_on:'2026-02-31'}],nextAfterId:null},4,null)).toThrow();
  });
  it('rejects duplicate or descending IDs and invalid continuation cursors',()=>{
    expect(()=>parseGarmentWearPage({status:'ok',revision:4,rows:[row,row],nextAfterId:null},4,null)).toThrow();
    expect(()=>parseGarmentWearPage({status:'ok',revision:4,rows:[row],nextAfterId:null},4,'b')).toThrow();
    expect(()=>parseGarmentWearPage({status:'ok',revision:4,rows:[row],nextAfterId:'a'},4,null)).toThrow();
    const rows=Array.from({length:250},(_,i)=>({...row,id:String(i).padStart(4,'0')}));
    expect(parseGarmentWearPage({status:'ok',revision:4,rows,nextAfterId:'0249'},4,null).rows).toHaveLength(250);
  });
  it('confirms only the next committed revision and matching record',()=>{
    expect(validateWearMutation({status:'applied',revision:5,entryId:'id',legacyPreserved:false},4,'id')).toEqual({legacyPreserved:false});
    expect(()=>validateWearMutation({status:'conflict',revision:5,entryId:'id',legacyPreserved:false},4,'id')).toThrow();
    expect(()=>validateWearMutation({status:'applied',revision:6,entryId:'id',legacyPreserved:false},4,'id')).toThrow();
    expect(()=>validateWearMutation({status:'applied',revision:5,entryId:'other',legacyPreserved:false},4,'id')).toThrow();
  });
});
