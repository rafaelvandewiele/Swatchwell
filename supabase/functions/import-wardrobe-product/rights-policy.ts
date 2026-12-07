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
// A documented legal review may establish a limited exception rather than
// an individual licence. An operator-reviewed route scope avoids requiring
// a separate registry entry for every item. It is not a public opt-in.
export type ReviewedRetailerScope = Readonly<{
  retailer:string;
  origin:string;
  pathPattern:RegExp; // anchored, immutable review-time route pattern
  allowedQueryKeys:readonly string[];
  purpose:RetailerPurpose;
  basis:"licence"|"reviewed-private-copy"|"reviewed-facts";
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
export function createReviewedRetailerAccess(grants:readonly ReviewedRetailerGrant[],now:()=>number=Date.now,scopes:readonly ReviewedRetailerScope[]=[]):RetailerAccess{
  const entries=grants.flatMap(grant=>{
    const url=exactHttps(grant.url);
    const expiry=Date.parse(grant.validUntil);
    if(!url||!grant.retailer.trim()||!grant.evidenceRef.trim()||
      !Number.isFinite(expiry)||grant.revoked||
      !["product-metadata","wardrobe-photo"].includes(grant.purpose))return [];
    return [{retailer:grant.retailer,url,purpose:grant.purpose,expiry}];
  });
  const routes=scopes.flatMap(scope=>{
    const url=exactHttps(scope.origin),expiry=Date.parse(scope.validUntil);
    if(!url||new URL(url).origin!==scope.origin||!scope.retailer.trim()||!scope.evidenceRef.trim()||
      !Number.isFinite(expiry)||scope.revoked||
      !["product-metadata","wardrobe-photo"].includes(scope.purpose)||
      !["licence","reviewed-private-copy","reviewed-facts"].includes(scope.basis)||
      (scope.basis==="reviewed-facts"&&scope.purpose!=="product-metadata")||
      !scope.pathPattern.source.startsWith("^")||!scope.pathPattern.source.endsWith("$")||
      !["","i"].includes(scope.pathPattern.flags)||scope.pathPattern.source.length>500||
      scope.pathPattern.test("/")||scope.pathPattern.test("/account")||scope.pathPattern.test("/cart")||
      scope.allowedQueryKeys.some(key=>!/^[a-z0-9_]{1,64}$/i.test(key)))return [];
    return [{retailer:scope.retailer,origin:scope.origin,purpose:scope.purpose,
      pattern:new RegExp(scope.pathPattern.source,scope.pathPattern.flags),
      keys:new Set(scope.allowedQueryKeys),expiry}];
  });
  return (retailer,url,purpose)=>{
    const target=exactHttps(url.href),time=now();
    if(!target||!Number.isFinite(time))return false;
    if(entries.some(entry=>entry.retailer===retailer&&entry.url===target&&entry.purpose===purpose&&entry.expiry>time))return true;
    if(/%(?:2f|5c|00|2e)/i.test(url.pathname)||url.pathname.length>500)return false;
    return routes.some(route=>route.retailer===retailer&&route.origin===url.origin&&route.purpose===purpose&&route.expiry>time&&
      route.pattern.exec(url.pathname)?.[0]===url.pathname&&[...url.searchParams].every(([key,value])=>
        route.keys.has(key)&&url.searchParams.getAll(key).length===1&&/^[a-z0-9._-]{1,100}$/i.test(value)));
  };
}

// Automatic photo copying remains disabled. A documented licence OR an applicable, reviewed legal
// exception may support a bounded route. Neither a checkbox nor public
// accessibility constitutes that review. Page/API/CDN/redirect scope and
// copying/storing the selected photo must be evaluated separately.
const reviewedGrants:readonly ReviewedRetailerGrant[]=Object.freeze([]);
// Bounded factual-only pilot; see docs/retailer-factual-pilot.md.
// This is an operator-requested technical assessment, not a photo licence.
const reviewedScopes:readonly ReviewedRetailerScope[]=Object.freeze([{
  retailer:"dstrezzed",origin:"https://www.dstrezzed.com",
  pathPattern:/^(?:\/nl)?\/products\/[a-z0-9][a-z0-9-]{0,159}\/?$/,
  allowedQueryKeys:["variant"],purpose:"product-metadata",basis:"reviewed-facts",
  evidenceRef:"docs/retailer-factual-pilot.md",validUntil:"2027-01-07T00:00:00Z",
}]);
const scopedRetailerAccess=createReviewedRetailerAccess(reviewedGrants,()=>Date.now(),reviewedScopes);
export const reviewedRetailerAccess:RetailerAccess=(retailer,url,purpose)=>{
  if(retailer==="dstrezzed"&&purpose==="product-metadata"&&!/^(?:\?variant=[0-9]{1,20})?$/.test(url.search))return false;
  return scopedRetailerAccess(retailer,url,purpose);
};
export function factualPilot(retailer:string,access:RetailerAccess):boolean{
  return retailer==="dstrezzed"&&access===reviewedRetailerAccess;
}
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


export function pageReservesRights(html:string):{metadata:boolean;photo:boolean}{
  let metadata=false,photo=false;
  for(const match of html.matchAll(/<meta\b[^>]{0,4096}>/gi)){
    const attrs=new Map<string,string>();
    for(const a of match[0].matchAll(/\b([a-z][a-z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/gi))
      attrs.set(a[1].toLowerCase(),a[2]??a[3]??a[4]??"");
    const name=(attrs.get("name")??attrs.get("property")??"").toLowerCase(),content=attrs.get("content")??"";
    if(name==="tdm-reservation"&&content.trim()==="1")metadata=true;
    if(name==="robots"||name==="googlebot"||name==="bingbot"){
      if(/(?:^|[\s,:;])noai(?:$|[\s,:;])/i.test(content))metadata=true;
      if(/(?:^|[\s,:;])(?:noimageai|noimageindex|noarchive)(?:$|[\s,:;])/i.test(content))photo=true;
    }
  }
  return {metadata,photo:metadata||photo};
}
