import {describe,expect,it} from "vitest";
import {analyzeSeasonalProfile,withPreferredPalette,type SeasonalProfile,type SubSeason} from "./seasonal-analysis";
import {getPaletteReviewOptions} from "./seasonal-palettes";
import {COMPARISON_AXES,type ComparisonChoice} from "./guided-seasonal-analysis";
import {GUIDED_SEASONAL_QUESTIONS,guidedProfile,guidedAnswer,withGuidedAnswer} from "./seasonal-questionnaire";

const unknown:SeasonalProfile={undertone:"uncertain",value:"uncertain",chroma:"uncertain",contrast:"uncertain"};
function choose(value:number):ComparisonChoice {
  return value===1?"first":value===.5?"slightly-first":value===0?"equal":value===-.5?"slightly-second":"second";
}
function comparisons(hue:number,depth:number,clarity:number,contrast:number):SeasonalProfile{
  const axes={undertone:hue,value:depth,chroma:clarity,contrast};
  let profile=guidedProfile(unknown);
  for(const [key,[axis,direction]] of Object.entries(COMPARISON_AXES)){
    profile=withGuidedAnswer(profile,key as keyof typeof COMPARISON_AXES,choose(axes[axis]*direction));
  }
  return profile;
}
describe("guided colour assessment",()=>{
  const examples:[SubSeason,number,number,number,number][]=[
    ["light-spring",.5,-1,.5,-.5],["true-spring",1,0,.5,0],["bright-spring",.5,0,1,.5],
    ["light-summer",-.5,-1,-.5,-.5],["true-summer",-1,0,-.5,0],["soft-summer",-.5,0,-1,-.5],
    ["soft-autumn",.5,0,-1,-.5],["true-autumn",1,0,-.5,0],["deep-autumn",.5,1,-.5,.5],
    ["deep-winter",-.5,1,.5,.5],["true-winter",-1,0,.5,0],["bright-winter",-.5,0,1,.5],
  ];
  it.each(examples)("can reach %s using concrete comparison evidence",(season,hue,depth,clarity,contrast)=>{
    const result=analyzeSeasonalProfile(comparisons(hue,depth,clarity,contrast));
    expect(result.subSeason).toBe(season);
    expect(result.evidence?.comparisonsAnswered).toBe(8);
    expect(result.evidence?.answered).toBe(8);
    expect(result.evidence?.conflicting).toBe(false);
    expect(result.evidence?.axes).toEqual({undertone:hue,value:depth,chroma:clarity,contrast});
    expect(result.confidence).not.toBe("low");
  });
  it("can identify a bright winter without forcing light natural colouring",()=>{
    const profile={...comparisons(-.5,0,1,.5),value:"deep" as const};
    expect(analyzeSeasonalProfile(profile).subSeason).toBe("bright-winter");
  });
  it("gives more weight to actual colour comparisons than self-description",()=>{
    const profile={...comparisons(-1,0,.5,0),undertone:"warm" as const};
    const result=analyzeSeasonalProfile(profile);
    expect(result.evidence?.axes.undertone).toBeLessThan(0);
    expect(result.season).toBe("winter");
    expect(result.evidence?.conflicting).toBe(false);
  });
  it("does not imply certainty when every answer is unknown or neutral",()=>{
    for(const profile of [guidedProfile(unknown),comparisons(0,0,0,0)]){
      const result=analyzeSeasonalProfile(profile);
      expect(result.subSeason).toBe("soft-summer");
      expect(result.status).toBe("needs_review");
      expect(result.confidence).toBe("low");
      expect(result.evidence?.alternative).toBeNull();
    }
    expect(analyzeSeasonalProfile(guidedProfile(unknown)).evidence?.answered).toBe(0);
    expect(analyzeSeasonalProfile(comparisons(0,0,0,0)).evidence?.answered).toBe(8);
  });
  it("flags substantial contradiction and offers a second palette",()=>{
    const profile={...comparisons(-.5,0,1,.5),comparisons:{...comparisons(-.5,0,1,.5).comparisons,redTemperature:"first" as const,neutralTemperature:"first" as const,greenTemperature:"first" as const}};
    const result=analyzeSeasonalProfile(profile);
    expect(result.evidence?.conflicting).toBe(true);
    expect(result.confidence).toBe("low");
    expect(result.evidence?.alternative).not.toBeNull();
  });
  it("keeps historical four-answer profiles stable until edited",()=>{
    const legacy:SeasonalProfile={undertone:"cool",value:"deep",chroma:"clear",contrast:"high"};
    expect(analyzeSeasonalProfile(legacy).subSeason).toBe("deep-winter");
    expect(analyzeSeasonalProfile(legacy).evidence).toBeUndefined();
    const upgraded=guidedProfile(legacy);
    expect(upgraded).toEqual({...legacy,assessmentVersion:3,comparisons:{}});
    expect(analyzeSeasonalProfile(upgraded).confidence).toBe("low");
    expect(legacy.comparisons).toBeUndefined();
  });
  it("supports all 12 accessible questions and rejects invalid stored evidence",()=>{
    expect(GUIDED_SEASONAL_QUESTIONS).toHaveLength(12);
    expect(new Set(GUIDED_SEASONAL_QUESTIONS.map(q=>q.key)).size).toBe(12);
    let p=guidedProfile(unknown);
    for(const q of GUIDED_SEASONAL_QUESTIONS){
      expect(guidedAnswer(p,q.key)).toBe("uncertain");
      expect(q.options.some(o=>o.value==="uncertain")).toBe(true);
      if(q.comparison){
        expect(q.options).toHaveLength(6);
        for(const swatch of [...q.comparison.first.colours,...q.comparison.second.colours])expect(swatch).toMatch(/^#[0-9a-f]{6}$/i);
        p=withGuidedAnswer(p,q.key,"slightly-first");
        expect(guidedAnswer(p,q.key)).toBe("slightly-first");
      }
    }
    expect(()=>withGuidedAnswer(p,"redTemperature","invalid")).toThrow(RangeError);
    expect(()=>analyzeSeasonalProfile({...p,comparisons:{redTemperature:"bad"} as never})).toThrow(RangeError);
    expect(()=>analyzeSeasonalProfile({...p,comparisons:[] as never})).toThrow(RangeError);
  });
});

describe("reviewed assessment and palette confirmation",()=>{
  it("does not interpret strong contrast or moderately clear colours as Bright Spring/Winter",()=>{
    for(const hue of [-.5,0,.5]){
      const result=analyzeSeasonalProfile(comparisons(hue,0,.5,1));
      expect(result.subSeason).not.toMatch(/^bright-/);
      expect(result.evidence?.brightSupported).toBe(false);
    }
    const result=analyzeSeasonalProfile(guidedProfile({undertone:"warm",value:"balanced",chroma:"clear",contrast:"high"}));
    expect(result.subSeason).not.toBe("bright-spring");
    expect(result.confidence).toBe("low");
  });
  it("does not claim a warm bright profile is certain when temperature evidence is neutral",()=>{
    const result=analyzeSeasonalProfile(comparisons(0,0,1,.5));
    expect(result.evidence?.version).toBe(3);
    expect(result.evidence?.temperatureAmbiguous).toBe(true);
    expect(result.status).toBe("needs_review");
    expect(result.confidence).toBe("low");
    expect([result.subSeason,result.evidence?.alternative].sort()).toEqual(["bright-spring","bright-winter"]);
    expect(result.evidence?.candidates).toContain("bright-winter");
  });
  it("keeps all v2 scores available until a user explicitly retakes the assessment",()=>{
    const old={...comparisons(0,0,1,.5)};
    delete old.assessmentVersion;
    const result=analyzeSeasonalProfile(old);
    expect(result.subSeason).toBe("bright-spring");
    expect(result.evidence?.version).toBe(2);
    expect(result.evidence?.temperatureAmbiguous).toBeUndefined();
  });
  it("can keep a user-selected Winter palette without rewriting the automatic Spring result",()=>{
    const original=comparisons(.5,0,1,.5);
    expect(analyzeSeasonalProfile(original).subSeason).toBe("bright-spring");
    const chosen=withPreferredPalette(original,"deep-winter");
    const restored=analyzeSeasonalProfile(JSON.parse(JSON.stringify(chosen)));
    expect(restored.season).toBe("winter");
    expect(restored.subSeason).toBe("deep-winter");
    expect(restored.selection).toEqual({source:"user",recommendedSubSeason:"bright-spring"});
    expect(restored.profile.comparisons).toEqual(original.comparisons);
    expect(original.preferredSubSeason).toBeUndefined();
    expect(analyzeSeasonalProfile(withPreferredPalette(chosen,null))).toEqual(analyzeSeasonalProfile(original));
    expect(guidedProfile(chosen).preferredSubSeason).toBeUndefined();
    expect(()=>analyzeSeasonalProfile({...chosen,preferredSubSeason:"fake" as never})).toThrow(RangeError);
  });
  it("makes every palette reviewable, without automatically storing or selecting a different profile",()=>{
    const profile=withPreferredPalette(comparisons(0,0,1,.5),"deep-winter");
    const review=getPaletteReviewOptions(profile);
    expect(review.automatic.selection).toBeUndefined();
    expect(review.palettes[0].subSeason).toBe(review.automatic.subSeason);
    expect(new Set(review.palettes.map(p=>p.subSeason)).size).toBe(12);
    expect(review.palettes).toHaveLength(12);
    expect(review.palettes.every(p=>p.colors.length===12)).toBe(true);
    expect(profile.preferredSubSeason).toBe("deep-winter");
  });
});
