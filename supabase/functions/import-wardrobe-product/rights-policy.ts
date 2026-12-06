// Rights approval and network safety are independent controls.
// A recognised retailer, public URL, affiliate link, robots allowance, user
// request or publicly accessible API does not itself establish a licence.
// Never populate these records from a request, a page, or an env variable.
export type RetailerPurpose = "product-metadata" | "wardrobe-photo";
export type RetailerAccess = (retailer:string,url:URL,purpose:RetailerPurpose)=>boolean;
export type ReviewedRetailerGrant = Readonly<{
  retailer:string;
  url:string;
  purpose:RetailerPurpose;
  // Reference to a restricted operator-held permission record, not its contents.
  evidenceRef:string;
  validUntil:string;
  revoked?:boolean;
}>;
function exactHttps(value:string):string|null{
  try{
    const url=new URL(value);
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
    return url.href;
  }catch{return null;}
}
export function createReviewedRetailerAccess(grants:readonly ReviewedRetailerGrant[],now:()=>number=Date.now):RetailerAccess{
  const entries=grants.flatMap(grant=>{
    const url=exactHttps(grant.url);
    const expiry=Date.parse(grant.validUntil);
    if(!url||!grant.retailer.trim()||!grant.evidenceRef.trim()||
      !Number.isFinite(expiry)||grant.revoked||
      !["product-metadata","wardrobe-photo"].includes(grant.purpose))return [];
    return [{retailer:grant.retailer,url,purpose:grant.purpose,expiry}];
  });
  return (retailer,url,purpose)=>{
    const target=exactHttps(url.href),time=now();
    return !!target&&Number.isFinite(time)&&entries.some(entry=>
      entry.retailer===retailer&&entry.url===target&&entry.purpose===purpose&&entry.expiry>time);
  };
}

// No reviewed permission covering automated commercial use is documented.
// Default deny is deliberate. Photo permission must explicitly cover copying,
// transfer to users, private cloud storage and display in Swatchwell.
// Exact URLs, including API/CDN/redirect targets, need separate approval.
const reviewedGrants:readonly ReviewedRetailerGrant[]=Object.freeze([]);
export const reviewedRetailerAccess=createReviewedRetailerAccess(reviewedGrants);
export class RetailerRightsError extends Error{
  constructor(){super("rights_not_verified");}
}

// Conservative additional stop signals, not a complete rights/terms review.
export function responseReservesRights(headers:Headers,image:boolean):boolean{
  const reservation=headers.get("tdm-reservation")??"";
  const robots=headers.get("x-robots-tag")??"";
  return /(?:^|[\s,])1(?:$|[\s,])/.test(reservation)||
    /(?:^|[\s,:;])noai(?:$|[\s,:;])/i.test(robots)||
    (image&&/(?:^|[\s,:;])(?:noimageai|noimageindex|noarchive)(?:$|[\s,:;])/i.test(robots));
}
