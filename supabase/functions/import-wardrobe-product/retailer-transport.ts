import {discardResponse} from "./response-body.ts";
import {RetailerRightsError,responseReservesRights} from "./rights-policy.ts";

export class RetailerHttpError extends Error {
  constructor(public readonly status: number) { super("Retailer unavailable"); }
}

type CheckedRequest={
  image:boolean;
  signal:AbortSignal;
  fetcher:typeof fetch;
  accept?:string;
  // Mandatory caller-provided retailer, rights and identity checks, applied
  // before every request, including the original URL and every redirect.
  checkHop:(url:URL,hop:number)=>void;
};

// Keep known HTTP and rights outcomes independent of body cancellation. A
// rejected/stalled cleanup must not turn a refusal into a retryable error.
export async function fetchCheckedRetailerResponse(url:URL,options:CheckedRequest):Promise<{response:Response;url:URL}>{
  const {image,signal,fetcher,accept,checkHop}=options;
  let next=url;
  for(let hop=0;hop<=3;hop++){
    signal.throwIfAborted();
    checkHop(next,hop);
    const response=await fetcher(next.href,{
      redirect:"manual",credentials:"omit",referrerPolicy:"no-referrer",signal,
      headers:{Accept:accept??(image?"image/jpeg,image/png,image/webp":"text/html,application/xhtml+xml")},
    });
    if(responseReservesRights(response.headers,image)){
      discardResponse(response);
      throw new RetailerRightsError();
    }
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get("location");
      discardResponse(response);
      if(!location)throw new Error("Invalid redirect");
      next=new URL(location,next);
      continue;
    }
    if(!response.ok){
      discardResponse(response);
      throw new RetailerHttpError(response.status);
    }
    return {response,url:next};
  }
  throw new Error("Too many redirects");
}
