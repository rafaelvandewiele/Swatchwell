import {
  getApprovedCombinations,getCompleteOutfitColours,
  type CuratedColourCombination,type FirstGarment,type GarmentColour,
} from '@swatchwell/color-engine';

export type NativeColourRole='upper'|'shirt'|'trousers';
export type NativeColourStage=0|1|2|3|4;
type SelectedColour=Readonly<GarmentColour>|null;
type CompleteColours=Readonly<Record<NativeColourRole,Readonly<GarmentColour>>>;

export interface NativeColourPreviewInput {
  readonly start:FirstGarment|null;
  readonly first:SelectedColour;
  readonly shirt:SelectedColour;
  readonly third:SelectedColour;
  readonly step:NativeColourStage;
}

export interface NativeColourPreview {
  readonly colours:Readonly<Record<NativeColourRole,SelectedColour>>;
  readonly currentRole:NativeColourRole|null;
  readonly currentColour:SelectedColour;
  readonly complete:CompleteColours|null;
  readonly combination:(Readonly<Omit<CuratedColourCombination,NativeColourRole>>&CompleteColours)|null;
}

function copyColour(colour:SelectedColour):GarmentColour|null {
  return colour?{name:colour.name,hex:colour.hex}:null;
}

/** Preserve the chosen palette while exposing only the current stage's role.
 * A complete illustration requires both the final stage and an approved outfit. */
export function buildNativeColourPreview(input:NativeColourPreviewInput):NativeColourPreview {
  const {start,step}=input;
  if(start===null)return {
    colours:{upper:null,shirt:null,trousers:null},currentRole:null,currentColour:null,complete:null,combination:null,
  };

  const first=copyColour(input.first),shirt=copyColour(input.shirt),third=copyColour(input.third);
  const thirdRole:NativeColourRole=start==='upper'?'trousers':'upper';
  const currentRole:NativeColourRole|null=step===1?start:step===2?'shirt':step===3?thirdRole:null;
  // The shared mapping remains authoritative once all selections are present.
  const full=first&&shirt&&third?getCompleteOutfitColours(start,first,shirt,third):null;
  const colours=full??{upper:start==='upper'?first:third,shirt,trousers:start==='trousers'?first:third};
  const approved=first&&shirt&&third
    ?getApprovedCombinations(start,first.hex,shirt.hex).find(row=>row[thirdRole].hex===third.hex)
    :undefined;
  const combination=approved?{
    ...approved,upper:{...approved.upper},shirt:{...approved.shirt},trousers:{...approved.trousers},
  }:null;

  return {
    colours,currentRole,currentColour:currentRole?colours[currentRole]:null,
    complete:step===4&&combination?full:null,combination,
  };
}
