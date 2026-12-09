import {pullbearProductRoute,pullbearInvalidSelection,pullbearSelectedColour} from "./pullbear-selection.ts";

// Negative evidence only: published examples use a repeated article/colour/view
// in the final folder and filename. Reject a known contradictory identity;
// do not invent URLs, expand a gallery, or infer a studio view from its suffix.
export function pullbearPhotoConflicts(photo:URL,page:URL):boolean{
  const product=pullbearProductRoute(page);
  if(!product||photo.hostname!=="static.pullandbear.net")return false;
  if(pullbearInvalidSelection(page))return true;
  const segments=photo.pathname.match(/^\/assets\/public\/(?:[a-f0-9]+\/){4}([^/]+)\/([^/]+)$/i);
  if(!segments)return false;
  const code=(segment:string,file:boolean)=>{
    try{
      const decoded=decodeURIComponent(segment);
      return (file?/^(\d{8})(\d{3})-([a-z0-9]{1,16})\.(?:jpe?g|png|webp)$/i:/^(\d{8})(\d{3})-([a-z0-9]{1,16})$/i).exec(decoded);
    }catch{return null;}
  };
  const folder=code(segments[1],false),file=code(segments[2],true);
  const colour=pullbearSelectedColour(page);
  // One independently identifiable segment is enough for negative evidence.
  // An opaque segment must never conceal a contradictory article or colour.
  for(const known of [folder,file])if(known&&(known[1]!==product.article||colour!==null&&known[2]!==colour))return true;
  return !!folder&&!!file&&(folder[1]!==file[1]||folder[2]!==file[2]||folder[3]!==file[3]);
}
