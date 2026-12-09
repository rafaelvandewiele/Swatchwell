import {pullbearProductRoute,pullbearInvalidSelection,pullbearSelectedColour} from "./pullbear-selection.ts";

// Negative evidence only: published examples use a repeated article/colour/view
// in the final folder and filename. Reject a known contradictory identity;
// do not invent URLs, expand a gallery, or infer a studio view from its suffix.
export function pullbearPhotoConflicts(photo:URL,page:URL):boolean{
  const product=pullbearProductRoute(page);
  if(!product||photo.hostname!=="static.pullandbear.net")return false;
  if(pullbearInvalidSelection(page))return true;
  const match=photo.pathname.match(/^\/assets\/public\/(?:[a-f0-9]+\/){4}(\d{8})(\d{3})-([a-z0-9]{1,16})\/(\d{8})(\d{3})-([a-z0-9]{1,16})\.(?:jpe?g|png|webp)$/i);
  if(!match)return false; // Opaque paths still need existing exact metadata evidence.
  const colour=pullbearSelectedColour(page);
  return match[1]!==product.article||match[1]!==match[4]||match[2]!==match[5]||match[3]!==match[6]||
    colour!==null&&match[2]!==colour;
}
