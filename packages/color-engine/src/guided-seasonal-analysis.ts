import type { SeasonalProfile, SeasonalAnalysisResult, SubSeason, ColorSeason, AnalysisConfidence } from "./seasonal-analysis";

export type AnalysisAxis = "undertone" | "value" | "chroma" | "contrast";
export const COMPARISON_AXES = {
  redTemperature: ["undertone", 1],
  greenTemperature: ["undertone", -1],
  neutralTemperature: ["undertone", 1],
  blueDepth: ["value", -1],
  purpleDepth: ["value", 1],
  tealClarity: ["chroma", -1],
  roseClarity: ["chroma", 1],
  outfitContrast: ["contrast", -1],
} as const satisfies Record<string, readonly [AnalysisAxis, 1|-1]>;
export type ComparisonKey = keyof typeof COMPARISON_AXES;
export const COMPARISON_CHOICES = ["first", "slightly-first", "equal", "slightly-second", "second", "uncertain"] as const;
export type ComparisonChoice = typeof COMPARISON_CHOICES[number];
export type ComparisonAnswers = Partial<Record<ComparisonKey, ComparisonChoice>>;
type Characteristics = Pick<SeasonalProfile, AnalysisAxis>;
export interface GuidedEvidence {
  version: 2 | 3;
  answered: number;
  comparisonsAnswered: number;
  total: number;
  axes: Record<AnalysisAxis, number | null>;
  characteristics: Characteristics;
  conflicting: boolean;
  alternative: SubSeason | null;
  /** Version 3 exposes uncertainty rather than using a silent warm/cool tie-break. */
  temperatureAmbiguous?: boolean;
  brightSupported?: boolean;
  candidates?: SubSeason[];
}

type Point = readonly [SubSeason, ColorSeason, number, number, number, number];
// Original editorial prototypes (not measured population averages).
// Brightness is independent of depth: bright winter/spring do not require
// light hair/skin. Contrast contributes weak evidence, not a season gate.
const POINTS: readonly Point[] = [
  ["light-spring","spring", .55,-.9,.45,-.5],
  ["true-spring","spring", .95,-.15,.6,0],
  ["bright-spring","spring", .45,0,.95,.6],
  ["light-summer","summer",-.55,-.9,-.35,-.5],
  ["true-summer","summer",-.95,-.1,-.55,-.15],
  ["soft-summer","summer",-.45,-.1,-.95,-.6],
  ["soft-autumn","autumn",.45,.1,-.95,-.6],
  ["true-autumn","autumn",.95,.2,-.55,-.1],
  ["deep-autumn","autumn",.55,.9,-.35,.55],
  ["deep-winter","winter",-.55,.9,.4,.6],
  ["true-winter","winter",-.95,.15,.6,.25],
  ["bright-winter","winter",-.45,0,.95,.7],
];
const AXES: readonly AnalysisAxis[]=["undertone","value","chroma","contrast"];
const WEIGHTS: Record<AnalysisAxis,number>={undertone:1.15,value:1,chroma:1,contrast:.3};
const numeric:Record<AnalysisAxis,Record<string,number|null>>={
  undertone:{warm:1,cool:-1,neutral:0,uncertain:null},
  value:{light:-1,deep:1,balanced:0,uncertain:null},
  chroma:{soft:-1,clear:1,balanced:0,uncertain:null},
  contrast:{low:-1,medium:0,high:1,uncertain:null},
};
const comparisonValue:Record<ComparisonChoice,number|null>={first:1,"slightly-first":.5,equal:0,"slightly-second":-.5,second:-1,uncertain:null};
export function isComparisonKey(key:string):key is ComparisonKey{
  return Object.prototype.hasOwnProperty.call(COMPARISON_AXES,key);
}
export function validateComparisons(value:unknown): asserts value is ComparisonAnswers{
  if(!value||typeof value!=="object"||Array.isArray(value))throw new RangeError("Invalid colour comparison answers");
  for(const [key,answer] of Object.entries(value)){
    if(!isComparisonKey(key)||!COMPARISON_CHOICES.includes(answer as ComparisonChoice))throw new RangeError("Invalid colour comparison answer");
  }
}
function classify<T extends string>(value:number|null,negative:T,mid:T,positive:T,uncertain:T):T{
  return value===null?uncertain:value<-.24?negative:value>.24?positive:mid;
}
export function analyzeGuidedProfile(profile:SeasonalProfile):SeasonalAnalysisResult{
  validateComparisons(profile.comparisons);
  const responses:Record<AnalysisAxis,{value:number;weight:number;comparison:boolean}[]>={undertone:[],value:[],chroma:[],contrast:[]};
  for(const axis of AXES){
    const value=numeric[axis][profile[axis]];
    if(value!==null)responses[axis].push({value,weight:1,comparison:false});
  }
  for(const [key,answer] of Object.entries(profile.comparisons)){
    if(!isComparisonKey(key))continue;
    const value=comparisonValue[answer as ComparisonChoice];
    const [axis,direction]=COMPARISON_AXES[key];
    if(value!==null)responses[axis].push({value:value*direction,weight:2,comparison:true});
  }
  const reviewed=profile.assessmentVersion===3;
  const axes:GuidedEvidence["axes"]={undertone:null,value:null,chroma:null,contrast:null};
  let answered=0,comparisonsAnswered=0,conflicting=false;
  for(const axis of AXES){
    const entries=responses[axis];
    answered+=entries.length;
    comparisonsAnswered+=entries.filter(entry=>entry.comparison).length;
    const weight=entries.reduce((sum,e)=>sum+e.weight,0);
    if(weight)axes[axis]=entries.reduce((sum,e)=>sum+e.value*e.weight,0)/weight;
    const positive=entries.filter(e=>e.value>.24).reduce((sum,e)=>sum+e.value*e.weight,0);
    const negative=entries.filter(e=>e.value<-.24).reduce((sum,e)=>sum-e.value*e.weight,0);
    if(positive>=.75&&negative>=.75&&Math.min(positive,negative)/Math.max(positive,negative)>=.4)conflicting=true;
  }
  const characteristics:Characteristics={
    undertone:classify(axes.undertone,"cool","neutral","warm","uncertain"),
    value:classify(axes.value,"light","balanced","deep","uncertain"),
    chroma:classify(axes.chroma,"soft","balanced","clear","uncertain"),
    contrast:classify(axes.contrast,"low","medium","high","uncertain"),
  };
  const informative=AXES.slice(0,3).some(axis=>Math.abs(axes[axis]??0)>.12);
  // A strong natural contrast is not, by itself, evidence of high chroma.
  // Reserve automatic bright profiles for positive, direct chroma evidence.
  const brightSupported=axes.chroma!==null&&axes.chroma>=.65&&responses.chroma.some(entry=>entry.comparison&&entry.value>=.5);
  const temperatureAmbiguous=axes.undertone===null||Math.abs(axes.undertone)<.25;
  const ranked=POINTS.map(point=>{
    let distance=0,totalWeight=0;
    AXES.forEach((axis,index)=>{
      const value=axes[axis];
      if(value===null)return;
      // Do not allow the number of questions for one dimension to make
      // that dimension dominate all others. A single answer is weaker.
      const support=responses[axis].some(e=>e.comparison)?1:.65;
      const weight=WEIGHTS[axis]*support;
      // Match the contrast target of the bright sister profiles. Otherwise
      // contrast alone can break a temperature tie in favour of Spring.
      const target=reviewed&&axis==="contrast"&&point[0].startsWith("bright-")?.65:point[index+2] as number;
      distance+=weight*(value-target)**2;totalWeight+=weight;
    });
    return {point,distance:totalWeight?distance/totalWeight:0};
  }).sort((a,b)=>a.distance-b.distance);
  const eligible=reviewed&&!brightSupported?ranked.filter(item=>!item.point[0].startsWith("bright-")):ranked;
  const best=informative?eligible[0]:ranked.find(item=>item.point[0]==="soft-summer")!;
  const second=informative?eligible[1]:null;
  // With missing/neutral temperature evidence, show the nearest other
  // temperature family even when the deterministic starting point is first.
  const opposite=informative&&reviewed&&temperatureAmbiguous?eligible.find(item=>Math.sign(item.point[2])!==Math.sign(best.point[2])):undefined;
  const margin=second?second.distance-best.distance:0;
  const primary=AXES.slice(0,3);
  const allPrimary=primary.every(axis=>axes[axis]!==null);
  const eachCompared=primary.every(axis=>responses[axis].some(entry=>entry.comparison));
  let confidence:AnalysisConfidence="low";
  if(informative&&!conflicting&&allPrimary){
    if(eachCompared&&comparisonsAnswered>=6&&answered>=8&&margin>=.065)confidence="high";
    else if(comparisonsAnswered>=3&&answered>=5&&margin>=.025)confidence="medium";
  }
  if(reviewed&&temperatureAmbiguous)confidence="low";
  const alternative=opposite?.point[0]??(second&&(confidence!=="high"||margin<.13)?second.point[0]:null);
  const candidates=informative?[...new Set([best.point[0],...(alternative?[alternative]:[]),...eligible.slice(0,3).map(item=>item.point[0])])]:[best.point[0]];
  const evidence:GuidedEvidence={version:reviewed?3:2,answered,comparisonsAnswered,total:4+Object.keys(COMPARISON_AXES).length,axes,characteristics,conflicting,alternative,
    ...(reviewed?{temperatureAmbiguous,brightSupported,candidates}:{})};
  return {
    season:best.point[1],subSeason:best.point[0],confidence,status:confidence==="low"?"needs_review":"classified",profile,evidence,
    reasons:[informative?"Based on your combined characteristics and colour comparisons.":"Not enough directional evidence; a provisional starting palette is shown.",
      conflicting?"Some colour comparisons point in opposite directions.":confidence==="low"?"Treat this result as tentative and compare the suggested palettes in daylight.":"The answers are reasonably consistent; this is a styling recommendation, not a measurement."],
  };
}
