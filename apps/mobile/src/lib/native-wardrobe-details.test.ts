import {describe,expect,it} from 'vitest';
import {calculateCostPerWear} from '@swatchwell/outfit-engine';
import {mergeWardrobeMutation,REMOVED_WARDROBE_PHOTO_KEY,WardrobeSyncConflict} from '@swatchwell/shared';
import {
  buildNativeWardrobeMutation,captureNativeWardrobeDraft,
  type NativeWardrobeDetailsInput,type NativeWardrobeDraft,
} from './native-wardrobe-details';

const owner='00000000-0000-4000-8000-000000000001';
const garment={
  id:'coat',name:'Coat',category:'Outerwear',brand:'Example',color:'#263B55',extraColors:['#ffffff'],
  imageKey:owner+'/coat',createdAt:100,notes:'Original note',purchasePrice:60,
  pattern:'solid',sourceUrl:'https://example.test/coat',legacy:{tags:['retained'],other:{value:1}},
};
const known={id:'coat',name:'Edited coat',category:'Outerwear',brand:'Example',color:'#263B55',extraColors:[],imageKey:owner+'/coat',createdAt:100};
function input(draft:NativeWardrobeDraft,changes:Partial<NativeWardrobeDetailsInput>={}):NativeWardrobeDetailsInput {
  return {purchasePrice:draft.priceText,notes:draft.notesText,priceChanged:false,notesChanged:false,...changes};
}
const next=(mutation:ReturnType<typeof buildNativeWardrobeMutation>)=>mutation.next as Record<string,unknown>;

describe('native wardrobe editable details',()=>{
  it('stores decimal input in euros rather than cents, including new drafts with untouched initial flags',()=>{
    const draft=captureNativeWardrobeDraft(owner,'coat',null);
    expect(draft).toEqual({ownerId:owner,id:'coat',previous:null,priceText:'',notesText:'',priceNeedsReview:false,notesNeedReview:false});
    for(const purchasePrice of ['29.95','29,95',' 29,95 ']){
      const mutation=buildNativeWardrobeMutation(draft,known,input(draft,{purchasePrice,notes:'  Fit notes\nSecond line  '}),true);
      expect(next(mutation).purchasePrice).toBe(29.95);
      expect(calculateCostPerWear(next(mutation).purchasePrice as number,5)).toBeCloseTo(5.99);
      expect(next(mutation).notes).toBe('Fit notes\nSecond line');
      expect(mutation.previous).toBeNull();
      expect(mutation.touch).toBe(true);
    }
  });

  it('distinguishes a missing or deliberately cleared purchase price from a real zero',()=>{
    const fresh=captureNativeWardrobeDraft(owner,'coat',null);
    const empty=next(buildNativeWardrobeMutation(fresh,known,input(fresh)));
    expect(Object.hasOwn(empty,'purchasePrice')).toBe(false);
    expect(empty.notes).toBe('');
    const zero=captureNativeWardrobeDraft(owner,'coat',{...garment,purchasePrice:0});
    expect(zero.priceText).toBe('0');
    expect(zero.priceNeedsReview).toBe(false);
    const unchanged=next(buildNativeWardrobeMutation(zero,known,input(zero)));
    expect(unchanged.purchasePrice).toBe(0);
    expect(calculateCostPerWear(unchanged.purchasePrice as number,2)).toBe(0);
    expect(Object.hasOwn(next(buildNativeWardrobeMutation(zero,known,input(zero,{purchasePrice:' ',priceChanged:true}))),'purchasePrice')).toBe(false);
    expect(next(buildNativeWardrobeMutation(fresh,known,input(fresh,{purchasePrice:'0'}))).purchasePrice).toBe(0);
    const missing=captureNativeWardrobeDraft(owner,'coat',{id:'coat'});
    expect(missing.priceNeedsReview).toBe(false);expect(missing.notesNeedReview).toBe(false);
    const preserved=next(buildNativeWardrobeMutation(missing,{...known,purchasePrice:25,notes:'Default'},input(missing)));
    expect(Object.hasOwn(preserved,'purchasePrice')).toBe(false);
    expect(Object.hasOwn(preserved,'notes')).toBe(false);
  });

  it('rejects invalid changed prices or long changed notes without rounding or truncating them',()=>{
    const draft=captureNativeWardrobeDraft(owner,'coat',garment);
    for(const purchasePrice of ['-1','1e3','3.141','1000000.01','1,234.56','NaN','€20']){
      expect(()=>buildNativeWardrobeMutation(draft,known,input(draft,{purchasePrice,priceChanged:true}))).toThrow('purchase price');
    }
    const notes='x'.repeat(301);
    expect(()=>buildNativeWardrobeMutation(draft,known,input(draft,{notes,notesChanged:true}))).toThrow('300');
    expect(next(buildNativeWardrobeMutation(draft,known,input(draft,{notes:'  '+'x'.repeat(300)+'  ',notesChanged:true}))).notes).toBe('x'.repeat(300));
    expect(next(buildNativeWardrobeMutation(draft,known,input(draft,{purchasePrice:'1000000',priceChanged:true}))).purchasePrice).toBe(1000000);
    expect(draft.previous).toEqual(garment);
  });

  it('retains unusual raw details and unknown metadata until explicitly replaced, while honoring optional-field removal',()=>{
    for(const purchasePrice of [-1,12.345,1000001,'29.95',null,{amount:42}]){
      const raw={...garment,purchasePrice,notes:' '+ 'n'.repeat(301)+' '};
      const draft=captureNativeWardrobeDraft(owner,'coat',raw);
      expect(draft.priceNeedsReview).toBe(true);expect(draft.notesNeedReview).toBe(true);
      expect(draft.notesText).toBe(raw.notes);
      const mutation=buildNativeWardrobeMutation(draft,{...known,purchasePrice:undefined,notes:'Coerced fallback'},input(draft));
      expect(mutation.previous).toEqual(raw);
      expect(next(mutation)).toEqual({...known,legacy:raw.legacy,purchasePrice,notes:raw.notes});
      expect(Object.hasOwn(next(mutation),'pattern')).toBe(false);
      expect(Object.hasOwn(next(mutation),'sourceUrl')).toBe(false);
      expect(next(mutation).legacy).not.toBe(raw.legacy);
      const changed=next(buildNativeWardrobeMutation(draft,known,input(draft,{purchasePrice:'15,50',notes:' Replacement ',priceChanged:true,notesChanged:true})));
      expect(changed.purchasePrice).toBe(15.5);expect(changed.notes).toBe('Replacement');
    }
    const unusualNotes={kind:'legacy',lines:['Keep this']};
    const draft=captureNativeWardrobeDraft(owner,'coat',{...garment,notes:unusualNotes});
    expect(draft.notesNeedReview).toBe(true);expect(draft.notesText).toBe('');
    expect(next(buildNativeWardrobeMutation(draft,known,input(draft))).notes).toEqual(unusualNotes);
    expect(next(buildNativeWardrobeMutation(draft,known,input(draft,{notesChanged:true}))).notes).toBe('');
    const whitespace=captureNativeWardrobeDraft(owner,'coat',{...garment,notes:'  Preserve\nspacing  '});
    expect(whitespace.notesNeedReview).toBe(false);
    expect(next(buildNativeWardrobeMutation(whitespace,known,input(whitespace))).notes).toBe('  Preserve\nspacing  ');
  });

  it('uses the captured raw garment despite later ref changes, rejects target changes/deletion and retains unrelated changes',()=>{
    const raw={...garment,legacy:{tags:['retained'],other:{value:1}}};
    const draft=captureNativeWardrobeDraft(owner,'coat',raw);
    raw.notes='Remote note';raw.legacy.tags.push('remote');
    const mutation=buildNativeWardrobeMutation(draft,known,input(draft,{notes:'Local note',notesChanged:true}));
    expect(mutation.previous).toEqual(garment);
    expect(()=>mergeWardrobeMutation([raw],mutation)).toThrow(WardrobeSyncConflict);
    expect(()=>mergeWardrobeMutation([],mutation)).toThrow(WardrobeSyncConflict);
    const unrelated={id:'shirt',notes:'Another device added this'};
    expect(mergeWardrobeMutation([garment,unrelated],mutation)).toEqual([mutation.next,unrelated]);
    expect(mergeWardrobeMutation([mutation.next,unrelated],mutation)).toEqual([mutation.next,unrelated]);
    (next(mutation).legacy as {tags:string[]}).tags.push('changed output');
    expect((draft.previous?.legacy as {tags:string[]}).tags).toEqual(['retained']);
    expect(((mutation.previous as Record<string,unknown>).legacy as {tags:string[]}).tags).toEqual(['retained']);
  });

  it('supports a confirmed own photo change as the new baseline while keeping typed details and detecting later remote notes',()=>{
    const original=captureNativeWardrobeDraft(owner,'coat',garment);
    const typed=input(original,{notes:'Typed before removing photo',notesChanged:true});
    const photoNext={...original.previous,imageKey:REMOVED_WARDROBE_PHOTO_KEY};
    const [acknowledged]=mergeWardrobeMutation([garment],{id:'coat',previous:original.previous,next:photoNext});
    const updated=captureNativeWardrobeDraft(owner,'coat',acknowledged);
    const mutation=buildNativeWardrobeMutation(updated,{...known,imageKey:REMOVED_WARDROBE_PHOTO_KEY},typed);
    expect(next(mutation).notes).toBe('Typed before removing photo');
    expect(next(mutation).purchasePrice).toBe(60);
    expect(next(mutation).imageKey).toBe(REMOVED_WARDROBE_PHOTO_KEY);
    expect(mergeWardrobeMutation([acknowledged],mutation)).toEqual([mutation.next]);
    expect(()=>mergeWardrobeMutation([{...acknowledged as Record<string,unknown>,notes:'Later remote note'}],mutation)).toThrow(WardrobeSyncConflict);
    expect(original.previous?.imageKey).toBe(garment.imageKey);
  });

  it('rejects mismatched identities and unsupported snapshot values rather than changing them during cloning',()=>{
    expect(()=>captureNativeWardrobeDraft('','coat',garment)).toThrow('Sign in');
    expect(()=>captureNativeWardrobeDraft(owner,'',null)).toThrow('identifier');
    for(const previous of [undefined,[],{...garment,id:'other'}])expect(()=>captureNativeWardrobeDraft(owner,'coat',previous)).toThrow('matches');
    for(const value of [Number.NaN,Number.POSITIVE_INFINITY,new Date(),()=>{}]){
      expect(()=>captureNativeWardrobeDraft(owner,'coat',{...garment,legacy:value})).toThrow('unsupported data');
    }
    const circular:Record<string,unknown>={...garment};circular.self=circular;
    expect(()=>captureNativeWardrobeDraft(owner,'coat',circular)).toThrow('unsupported data');
    const draft=captureNativeWardrobeDraft(owner,'coat',garment);
    expect(()=>buildNativeWardrobeMutation(draft,{...known,id:'other'},input(draft))).toThrow('matches');
    expect(()=>buildNativeWardrobeMutation({...draft,id:'other'},known,input(draft))).toThrow('matches');
  });
});
