// A public title or a narrative evidence note is not a verified import result.
// A live pass must record the exact expected importer output independently.
type Expected = {url:string; expectedCategory:string|null; expectedImportName?:string|null; expectedVariant?:string|null};
type Observed = {sourceUrl:string; name:string; category:string; variant:string; reviewReference:string};
const text=(value:unknown):value is string=>typeof value==="string"&&value.trim().length>0;
const normalized=(value:string)=>value.normalize("NFC").trim().replace(/\s+/gu," ").toLowerCase();
export function verifiedProductIdentity(expected:Expected,observed:Observed,relation:(links:readonly unknown[],page:URL)=>string):boolean{
  if(!text(expected.expectedImportName)||!text(expected.expectedVariant)||!text(expected.expectedCategory)||
    !text(observed.name)||!text(observed.variant)||!text(observed.reviewReference)||!text(observed.sourceUrl))return false;
  if(normalized(expected.expectedImportName)!==normalized(observed.name)||
    normalized(expected.expectedVariant)!==normalized(observed.variant)||expected.expectedCategory!==observed.category)return false;
  try{return relation([observed.sourceUrl],new URL(expected.url))==="exact";}catch{return false;}
}
