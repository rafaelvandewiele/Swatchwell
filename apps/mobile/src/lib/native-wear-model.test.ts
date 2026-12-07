import {describe,expect,it} from 'vitest';
import {normalizeNativeWardrobe} from './native-style-data';
import {completedNativeWearDraft,isNativeWearDate,localNativeWearDate,readNativeWearMutationResult,readNativeWearPage,readNativeWearRevisionResult,
  sameNativeGarmentWear,sameNativeOutfitWear,sortNativeWearRows,validateNativeWearCommand,validateNativeWearInput,
  type NativeOutfitWear,type NativeWearCommand,type NativeWearDraft,type NativeWearSnapshot} from './native-wear-model';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const today='2026-12-07';
const wardrobe=normalizeNativeWardrobe(Array.from({length:65},(_,i)=>({id:'item-'+i,name:'Shirt '+i,category:'Shirts',color:'#ffffff'})));
const garment=(n=1)=>({id:id(n),item_id:'item-'+n,worn_on:'2026-12-01'});
const outfit=(n=1):NativeOutfitWear=>({id:id(n),item_ids:['item-0','missing'],outfit_name:'Evening',worn_on:'2026-12-01',created_at:'2026-12-01T10:00:00.123456+00:00'});
const page=(rows:unknown[],revision=12,nextAfterId:string|null=null)=>({status:'ok',revision,rows,nextAfterId});
const snapshot=():NativeWearSnapshot=>({accountId:id(900),revision:12,outfits:[outfit()],garments:[garment()],wardrobe,photos:{}});

describe('native wear draft validation',()=>{
  it('uses the device calendar day and accepts only real nonfuture write dates',()=>{
    expect(localNativeWearDate(new Date(2026,0,2,23,59))).toBe('2026-01-02');
    expect(isNativeWearDate('2024-02-29',today)).toBe(true);
    expect(isNativeWearDate(today,today)).toBe(true);
    for(const value of ['0000-01-01','2026-02-29','2026-13-01','2026-12-08','2026-1-01','2026-12-01T00:00:00Z','']){
      expect(isNativeWearDate(value,today)).toBe(false);
    }
  });
  it('normalizes a valid name, copies selection, and bounds unique current owned IDs',()=>{
    const input={wornOn:today,name:'  Birthday dinner  ',itemIds:['item-0','item-1']};
    const accepted=validateNativeWearInput(input,wardrobe,today);
    expect(accepted).toEqual({...input,name:'Birthday dinner'});
    expect(accepted?.itemIds).not.toBe(input.itemIds);
    expect(validateNativeWearInput({...input,itemIds:wardrobe.slice(0,64).map(row=>row.item.id)},wardrobe,today)).not.toBeNull();
    for(const changed of [{itemIds:[]},{itemIds:['missing']},{itemIds:['item-0','item-0']},
      {itemIds:wardrobe.map(row=>row.item.id)},{name:'x'.repeat(2001)},{name:'line\nbreak'},{wornOn:'2026-12-08'}]){
      expect(validateNativeWearInput({...input,...changed},wardrobe,today)).toBeNull();
    }
  });
});

describe('complete native wear snapshot parsing',()=>{
  it('preserves older names, missing/repeated/blank IDs and future historical dates without applying write limits',()=>{
    const historical={...outfit(),outfit_name:'x'.repeat(2001)+'\nlegacy',item_ids:['missing','missing','',...Array(65).fill('legacy')],worn_on:'2099-12-01'};
    const loaded=readNativeWearPage('outfit',page([historical]),null,null).rows[0];
    expect(loaded).toEqual(historical);
    expect(loaded.item_ids).not.toBe(historical.item_ids);
    expect(readNativeWearPage('garment',page([{...garment(),item_id:''}]),null,null).rows[0].item_id).toBe('');
  });
  it('rejects malformed rows rather than filtering them out of totals',()=>{
    for(const changed of [{id:'bad'},{id:'ABCDEFAB-0000-4000-8000-000000000001'},{worn_on:'2026-02-30'},
      {created_at:'2026-12-01T25:00:00Z'},{created_at:'2026-02-30T12:00:00Z'},{item_ids:[]},{item_ids:['shirt',null]},
      {outfit_name:undefined}]){
      expect(()=>readNativeWearPage('outfit',page([{...outfit(),...changed}]),null,null)).toThrow();
    }
    for(const changed of [{id:'bad'},{item_id:null},{worn_on:'0000-01-01'}]){
      expect(()=>readNativeWearPage('garment',page([{...garment(),...changed}]),null,null)).toThrow();
    }
  });
  it('requires a fixed safe revision, ascending unique IDs and complete continuation cursors',()=>{
    const rows=Array.from({length:250},(_,i)=>garment(i+1));
    expect(readNativeWearPage('garment',page(rows,12,id(250)),null,null).nextAfterId).toBe(id(250));
    expect(readNativeWearPage('garment',page([garment(251)],12),12,id(250)).rows).toEqual([garment(251)]);
    for(const value of [{status:'ok',revision:-1},{status:'ok',revision:1.5},{status:'conflict',revision:12},{status:'ok',revision:Number.MAX_SAFE_INTEGER+1}]){
      expect(()=>readNativeWearRevisionResult(value)).toThrow();
    }
    for(const value of [page([garment(2),garment(1)]),page([garment(),garment()]),page([...rows,garment(251)]),
      page(rows,12,id(249)),page([garment()],12,id(1)),{...page([]),nextAfterId:undefined}]){
      expect(()=>readNativeWearPage('garment',value,null,null)).toThrow();
    }
    expect(()=>readNativeWearPage('garment',page([garment(251)],13),12,id(250))).toThrow();
    expect(()=>readNativeWearPage('garment',page([],12),12,id(250))).toThrow();
    expect(()=>readNativeWearPage('garment',page(rows),12,null)).toThrow();
    expect(()=>readNativeWearPage('garment',page(rows),null,id(250))).toThrow();
  });
  it('sorts copies for display and compares the full original record before edit/remove',()=>{
    const rows=[outfit(1),{...outfit(2),worn_on:'2026-12-02'},outfit(3)];
    expect(sortNativeWearRows(rows).map(row=>row.id)).toEqual([id(2),id(3),id(1)]);
    expect(rows.map(row=>row.id)).toEqual([id(1),id(2),id(3)]);
    expect(sameNativeOutfitWear(outfit(),{...outfit(),item_ids:[...outfit().item_ids]})).toBe(true);
    for(const changed of [{outfit_name:'Changed'},{worn_on:'2026-12-02'},{created_at:'2026-12-01T10:00:00.123457+00:00'},
      {item_ids:['missing','item-0']},{item_ids:['item-0']},{id:'invalid'}]){
      expect(sameNativeOutfitWear(outfit(),{...outfit(),...changed})).toBe(false);
    }
    expect(sameNativeGarmentWear(garment(),{...garment()})).toBe(true);
    expect(sameNativeGarmentWear(garment(),{...garment(),worn_on:'2026-12-02'})).toBe(false);
    expect(sameNativeGarmentWear(garment(),{...garment(),item_id:'other'})).toBe(false);
  });
});

describe('native wear command and acknowledgement boundary',()=>{
  it('accepts all six supported atomic actions and permits historical missing items on move/remove',()=>{
    const commands:NativeWearCommand[]=[
      {action:'outfit_add',entryId:id(2),itemIds:['item-0'],name:null,wornOn:today},
      {action:'outfit_move',entryId:id(1),wornOn:today},{action:'outfit_remove',entryId:id(1)},
      {action:'manual_add',itemIds:['item-1'],wornOn:'2026-12-01'},{action:'garment_remove',entryId:id(1)},{action:'garment_reset'},
    ];
    for(const command of commands)expect(validateNativeWearCommand(snapshot(),command,today)).toEqual(command);
  });
  it('rejects absent targets, reused outfit IDs, unowned selections, unsupported fields and invalid dates',()=>{
    const bad:unknown[]=[{action:'outfit_add',entryId:id(1),itemIds:['item-0'],name:null,wornOn:today},
      {action:'outfit_remove',entryId:id(999)},{action:'garment_remove',entryId:id(999)},
      {action:'outfit_move',entryId:id(1),wornOn:'2026-12-08'},
      {action:'manual_add',itemIds:['item-0','item-1'],wornOn:today},{action:'manual_add',itemIds:['missing'],wornOn:today},
      {action:'garment_reset',expectedUserId:id(901)},{action:'garment_move',entryId:id(1),wornOn:today}];
    for(const command of bad)expect(()=>validateNativeWearCommand(snapshot(),command as NativeWearCommand,today)).toThrow();
    expect(()=>validateNativeWearCommand({...snapshot(),revision:Number.MAX_SAFE_INTEGER},{action:'garment_reset'},today)).toThrow();
  });
  it('confirms exact next revision/entry ID, preserves legacy warning, and distinguishes known refusals',()=>{
    expect(readNativeWearMutationResult({status:'applied',revision:13,entryId:id(1),legacyPreserved:true},12,id(1)))
      .toEqual({status:'applied',revision:13,legacyPreserved:true});
    expect(readNativeWearMutationResult({status:'applied',revision:13,entryId:null,legacyPreserved:false},12,null).status).toBe('applied');
    expect(readNativeWearMutationResult({status:'conflict',revision:14},12,id(1))).toEqual({status:'changed',revision:14});
    expect(readNativeWearMutationResult({status:'not_found',revision:12},12,id(1))).toEqual({status:'changed',revision:12});
    expect(readNativeWearMutationResult({status:'planner_linked',revision:12},12,id(1))).toEqual({status:'plannerLinked',revision:12});
    for(const value of [{status:'applied',revision:12,entryId:id(1),legacyPreserved:false},
      {status:'applied',revision:13,entryId:id(2),legacyPreserved:false},{status:'applied',revision:13,entryId:id(1)},
      {status:'conflict',revision:12},{status:'not_found',revision:13},{status:'planner_linked',revision:13},{status:'error',code:'reload_required'}]){
      expect(()=>readNativeWearMutationResult(value,12,id(1))).toThrow();
    }
  });
});

describe('native wear uncertain draft recovery',()=>{
  function draft(kind:NativeWearDraft['kind']):NativeWearDraft {
    const input={wornOn:kind==='garment'?'2026-12-01':'2026-12-02',name:'Evening',itemIds:kind==='garment'?['item-1']:['item-0','missing']};
    return {key:1,kind,input,initial:{...input,itemIds:[...input.itemIds]},original:kind==='move'?outfit():null,
      revision:12,entryId:kind==='move'?id(1):kind==='outfit'?id(2):null,submitted:{...input,itemIds:[...input.itemIds]},
      open:true,reviewRequired:true,problem:'uncertain'};
  }
  it('never treats an existing aggregate garment day as proof that an uncertain manual add succeeded',()=>{
    const manual=draft('garment');
    for(const problem of ['uncertain','changed','plannerLinked',null] as const){
      expect(completedNativeWearDraft({...manual,problem},snapshot())).toBeNull();
      expect(completedNativeWearDraft({...manual,problem},{...snapshot(),revision:13})).toBeNull();
      expect(completedNativeWearDraft({...manual,problem},{...snapshot(),garments:[]})).toBeNull();
    }
  });
  it('recognizes the retained outfit ID even if later changed, but never a matching outfit with another ID',()=>{
    const created=draft('outfit');
    const matching={...outfit(2),worn_on:created.submitted!.wornOn};
    expect(completedNativeWearDraft(created,{...snapshot(),outfits:[matching]})).toContain('already recorded on 2026-12-02');
    expect(completedNativeWearDraft(created,{...snapshot(),outfits:[{...matching,outfit_name:'Later edit',worn_on:'2026-12-03'}]}))
      .toContain('already recorded on 2026-12-03');
    expect(completedNativeWearDraft(created,{...snapshot(),outfits:[{...matching,id:id(3)}]})).toBeNull();
    expect(completedNativeWearDraft(created,{...snapshot(),outfits:[]})).toBeNull();
  });
  it('recognizes an outfit move only when that original record has the submitted date',()=>{
    const moved=draft('move');
    expect(completedNativeWearDraft(moved,{...snapshot(),outfits:[{...outfit(),worn_on:'2026-12-02'}]}))
      .toContain('now recorded for 2026-12-02');
    for(const outfits of [[outfit()],[{...outfit(),worn_on:'2026-12-03'}],[{...outfit(2),worn_on:'2026-12-02'}],[]]){
      expect(completedNativeWearDraft(moved,{...snapshot(),outfits})).toBeNull();
    }
  });
  it('requires an attempted submission and a snapshot while leaving draft and history untouched',()=>{
    const created=draft('outfit'),loaded={...snapshot(),outfits:[outfit(2)]};
    const before=JSON.stringify({created,loaded});
    expect(completedNativeWearDraft({...created,submitted:null},loaded)).toBeNull();
    expect(completedNativeWearDraft(created,null)).toBeNull();
    expect(completedNativeWearDraft(null,loaded)).toBeNull();
    expect(completedNativeWearDraft(created,loaded)).not.toBeNull();
    expect(JSON.stringify({created,loaded})).toBe(before);
  });
});
