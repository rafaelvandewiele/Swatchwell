import {describe,expect,it} from 'vitest';
import {CURATED_COLOUR_COMBINATIONS,type FirstGarment} from '@swatchwell/color-engine';
import {buildNativeColourPreview,type NativeColourPreviewInput,type NativeColourStage} from './native-colour-preview';

const approved=CURATED_COLOUR_COMBINATIONS.find(row=>new Set([row.upper.hex,row.shirt.hex,row.trousers.hex]).size===3)!;
const expected={upper:approved.upper,shirt:approved.shirt,trousers:approved.trousers};
const starts=['upper','trousers'] as const;
function selected(start:FirstGarment,step:NativeColourStage=4):NativeColourPreviewInput {
  return {start,first:approved[start],shirt:approved.shirt,third:approved[start==='upper'?'trousers':'upper'],step};
}

describe('native colour garment previews',()=>{
  it('keeps an unchosen starting piece empty, including stale retained colour values',()=>{
    for(const step of [0,1,2,3,4] as const){
      expect(buildNativeColourPreview({...selected('upper',step),start:null})).toEqual({
        colours:{upper:null,shirt:null,trousers:null},currentRole:null,currentColour:null,complete:null,combination:null,
      });
    }
  });

  it.each(starts)('keeps reset and partial selections unfilled when starting with %s',(start)=>{
    const reset={start,first:null,shirt:null,third:null,step:1} satisfies NativeColourPreviewInput;
    expect(buildNativeColourPreview(reset)).toEqual({
      colours:{upper:null,shirt:null,trousers:null},currentRole:start,currentColour:null,complete:null,combination:null,
    });
    const thirdRole=start==='upper'?'trousers':'upper';
    const partial=buildNativeColourPreview({...selected(start,2),third:null});
    expect(partial.colours).toEqual({[start]:approved[start],shirt:approved.shirt,[thirdRole]:null});
    expect(partial.currentRole).toBe('shirt');
    expect(partial.currentColour).toEqual(approved.shirt);
    expect(partial.complete).toBeNull();
    expect(partial.combination).toBeNull();
    const waiting=buildNativeColourPreview({...selected(start,3),third:null});
    expect(waiting.currentRole).toBe(thirdRole);
    expect(waiting.currentColour).toBeNull();
  });

  it.each(starts)('preserves colours on Previous while exposing one role per intermediate stage for %s',(start)=>{
    const roles=[start,'shirt',start==='upper'?'trousers':'upper'] as const;
    for(const step of [1,2,3] as const){
      const preview=buildNativeColourPreview(selected(start,step));
      expect(preview.colours).toEqual(expected);
      expect(preview.currentRole).toBe(roles[step-1]);
      expect(preview.currentColour).toEqual(expected[roles[step-1]]);
      expect(preview.combination?.id).toBe(approved.id);
      expect(preview.complete).toBeNull();
    }
    const before=buildNativeColourPreview(selected(start,0));
    expect(before.currentRole).toBeNull();
    expect(before.currentColour).toBeNull();
    expect(before.complete).toBeNull();
  });

  it.each(starts)('maps an approved complete selection to the correct garments from %s',(start)=>{
    const preview=buildNativeColourPreview(selected(start));
    expect(preview.colours).toEqual(expected);
    expect(preview.complete).toEqual(expected);
    expect(preview.currentRole).toBeNull();
    expect(preview.currentColour).toBeNull();
    expect(preview.combination).toEqual(approved);
  });

  it.each(starts)('refuses incomplete or unapproved full previews from %s',(start)=>{
    for(const field of ['first','shirt','third'] as const){
      const incomplete=buildNativeColourPreview({...selected(start),[field]:null});
      expect(incomplete.complete).toBeNull();
      expect(incomplete.combination).toBeNull();
      const unapproved=buildNativeColourPreview({...selected(start),[field]:{name:'Not a curated choice',hex:'#010203'}});
      expect(unapproved.complete).toBeNull();
      expect(unapproved.combination).toBeNull();
    }
  });

  it('does not mutate or return colour records owned by the selections or shared catalogue',()=>{
    const input=Object.freeze({
      start:'trousers' as const,first:Object.freeze({...approved.trousers}),shirt:Object.freeze({...approved.shirt}),
      third:Object.freeze({...approved.upper}),step:4 as const,
    });
    const before=JSON.stringify(input),catalogueBefore=JSON.stringify(approved);
    const preview=buildNativeColourPreview(input),again=buildNativeColourPreview(input);
    expect(JSON.stringify(input)).toBe(before);
    expect(JSON.stringify(approved)).toBe(catalogueBefore);
    expect(preview.colours.upper).not.toBe(input.third);
    expect(preview.colours.shirt).not.toBe(input.shirt);
    expect(preview.colours.trousers).not.toBe(input.first);
    expect(preview.combination).not.toBe(approved);
    for(const role of ['upper','shirt','trousers'] as const){
      expect(preview.combination?.[role]).not.toBe(approved[role]);
      expect(preview.colours[role]).not.toBe(again.colours[role]);
    }
  });
});
