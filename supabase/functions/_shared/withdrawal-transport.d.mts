export function withdrawalCorsHeaders(origin:string,testOrigin?:string|null):Record<string,string>|null;
export function submitPublicWithdrawal(base:string,publishableKey:string,payload:unknown,challenge:string,request?:typeof fetch):Promise<unknown>;
export function fetchWithdrawalAvailability(base:string,publishableKey:string,request?:typeof fetch):Promise<boolean>;
