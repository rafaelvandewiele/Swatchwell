import type { SeasonalProfile } from "./seasonal-analysis";
import {COMPARISON_CHOICES,isComparisonKey,type AnalysisAxis,type ComparisonKey,type ComparisonChoice} from "./guided-seasonal-analysis";

export const SEASONAL_QUESTIONS = [
  {
    key: "undertone",
    title: "Your undertone",
    description:
      "When you compare warm or cool colours near your face, which temperature seems more harmonious? For example, compare peach or coral with rose or berry in natural daylight. Focus on which group seems to work better with your overall colouring.",
    options: [
      {
        value: "warm",
        label: "Warm",
        detail: "Golden, peach or yellow-based colours seem more harmonious.",
      },
      {
        value: "cool",
        label: "Cool",
        detail: "Blue-based pink, rose or berry colours seem more harmonious.",
      },
      {
        value: "neutral",
        label: "Neutral",
        detail: "Warm and cool colours seem similarly harmonious.",
      },
      {
        value: "uncertain",
        label: "Not sure",
        detail: "I cannot confidently tell which temperature suits me better.",
      },
    ],
  },
  {
    key: "value",
    title: "Your natural colour depth",
    description:
      "Consider your natural hair, eyes and skin colouring together, not your skin tone alone. Does your overall natural colouring give a lighter or darker impression? Think of the difference between naturally light hair and eyes versus naturally dark hair and eyes.",
    options: [
      {
        value: "light",
        label: "Light",
        detail: "My overall natural colouring gives a relatively light impression.",
      },
      {
        value: "deep",
        label: "Dark",
        detail: "My overall natural colouring gives a relatively dark impression.",
      },
      {
        value: "balanced",
        label: "Balanced",
        detail: "My overall colouring is neither particularly light nor particularly dark.",
      },
      {
        value: "uncertain",
        label: "Not sure",
        detail: "I cannot confidently judge the overall depth of my natural colouring.",
      },
    ],
  },
  {
    key: "chroma",
    title: "Your colour clarity",
    description:
      "When you compare muted or vivid colours near your face, which generally seems more harmonious? For example, compare dusty rose, sage or slate blue with brighter pink, emerald or cobalt. Try to compare colours of a similar hue in natural daylight.",
    options: [
      {
        value: "soft",
        label: "Soft",
        detail: "Muted, understated colours such as dusty rose or sage seem more harmonious.",
      },
      {
        value: "clear",
        label: "Clear",
        detail: "Bright, vivid colours such as emerald or cobalt seem more harmonious.",
      },
      {
        value: "balanced",
        label: "Balanced",
        detail: "Both muted and vivid colours seem similarly suitable.",
      },
      {
        value: "uncertain",
        label: "Not sure",
        detail: "I cannot confidently tell whether muted or vivid colours suit me better.",
      },
    ],
  },
  {
    key: "contrast",
    title: "Your natural contrast",
    description:
      "Look at the natural features of your face — your hair, eyes and skin colouring. How much difference is there between their lightness and darkness? Are those differences subtle, moderate or strong? For example, very dark hair with much lighter eyes often creates stronger contrast.",
    options: [
      {
        value: "low",
        label: "Low",
        detail: "My natural features have relatively similar levels of lightness and darkness.",
      },
      {
        value: "medium",
        label: "Medium",
        detail: "There are some noticeable differences between my natural features.",
      },
      {
        value: "high",
        label: "High",
        detail: "There are strong differences between lighter and darker natural features.",
      },
      {
        value: "uncertain",
        label: "Not sure",
        detail: "I cannot confidently judge the contrast between my natural features.",
      },
    ],
  },
] as const satisfies readonly {
  key: AnalysisAxis;
  title: string;
  description: string;
  options: readonly {
    value: string;
    label: string;
    detail: string;
  }[];
}[];


export const COLOUR_CLARITY_SWATCHES = {
  soft: ["#B8878C", "#9AA58A", "#778A9C"],
  clear: ["#E83E8C", "#16865B", "#2455D6"],
} as const;

export interface GuidedQuestion {
  key: AnalysisAxis|ComparisonKey;
  title: string;
  description: string;
  options: readonly {value:string;label:string;detail:string}[];
  comparison?: { first:{label:string;colours:readonly string[]};second:{label:string;colours:readonly string[]} };
}
export const GUIDED_COMPARISON_INSTRUCTIONS="Compare the colours near your face in indirect daylight. Use real fabrics when possible, without filters or tinted lighting. Choose the option that makes your features look more balanced, not simply your favourite colour.";
export const GUIDED_SCREEN_NOTE="Screen colours are examples only. If you cannot compare reliably, choose Not sure.";
const comparisonOptions:GuidedQuestion["options"]=[{"value":"first","label":"First comparison is clearly better","detail":""},{"value":"slightly-first","label":"First comparison is slightly better","detail":""},{"value":"equal","label":"Both work equally well","detail":""},{"value":"slightly-second","label":"Second comparison is slightly better","detail":""},{"value":"second","label":"Second comparison is clearly better","detail":""},{"value":"uncertain","label":"Not sure","detail":""}];
export const GUIDED_SEASONAL_QUESTIONS:readonly GuidedQuestion[]=[
  ...SEASONAL_QUESTIONS,
  {...{"key":"redTemperature","title":"Compare warm and cool reds","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Warm tomato red","colours":["#C95542"]},"second":{"label":"Cool raspberry red","colours":["#BF4A70"]}}},options:comparisonOptions},
  {...{"key":"greenTemperature","title":"Compare two greens","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Cool blue-green","colours":["#377E7B"]},"second":{"label":"Warm olive green","colours":["#78844A"]}}},options:comparisonOptions},
  {...{"key":"neutralTemperature","title":"Compare light neutrals","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Warm ivory","colours":["#F3E4C9"]},"second":{"label":"Cool soft white","colours":["#E8EAF2"]}}},options:comparisonOptions},
  {...{"key":"blueDepth","title":"Compare lighter and deeper blues","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Light blue","colours":["#A8C4E4"]},"second":{"label":"Deep navy","colours":["#294565"]}}},options:comparisonOptions},
  {...{"key":"purpleDepth","title":"Compare two depths of purple","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Deep plum","colours":["#5B416D"]},"second":{"label":"Light lavender","colours":["#C0A8D0"]}}},options:comparisonOptions},
  {...{"key":"tealClarity","title":"Compare muted and vivid teal","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Muted teal","colours":["#628A87"]},"second":{"label":"Vivid teal","colours":["#008D86"]}}},options:comparisonOptions},
  {...{"key":"roseClarity","title":"Compare two rose colours","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Vivid rose","colours":["#CE527E"]},"second":{"label":"Muted rose","colours":["#A77A88"]}}},options:comparisonOptions},
  {...{"key":"outfitContrast","title":"Compare colour combinations","description":"Look at the overall balance of your face. If neither looks good or you cannot tell, choose Not sure.","comparison":{"first":{"label":"Gentle contrast","colours":["#8498AE","#A7B7C7"]},"second":{"label":"Strong contrast","colours":["#E7EDF5","#24364B"]}}},options:comparisonOptions}
];
export function guidedProfile(profile:SeasonalProfile):SeasonalProfile{
  const next:SeasonalProfile={...profile,assessmentVersion:3,comparisons:{...profile.comparisons}};
  delete next.preferredSubSeason;
  return next;
}
export function guidedAnswer(profile:SeasonalProfile,key:GuidedQuestion["key"]):string{
  return isComparisonKey(key)?profile.comparisons?.[key]??"uncertain":profile[key];
}
export function withGuidedAnswer(profile:SeasonalProfile,key:GuidedQuestion["key"],value:string):SeasonalProfile{
  const question=GUIDED_SEASONAL_QUESTIONS.find(item=>item.key===key);
  if(!question||!question.options.some(option=>option.value===value))throw new RangeError("Invalid guided answer");
  if(isComparisonKey(key)){
    if(!COMPARISON_CHOICES.includes(value as ComparisonChoice))throw new RangeError("Invalid comparison");
    return {...guidedProfile(profile),comparisons:{...profile.comparisons,[key]:value as ComparisonChoice}};
  }
  return {...guidedProfile(profile),[key]:value} as SeasonalProfile;
}
