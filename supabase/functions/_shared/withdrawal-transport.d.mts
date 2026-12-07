export function withdrawalCorsHeaders(origin:string,testOrigin?:string|null):Record<string,string>|null;
export function submitPublicWithdrawal(base:string,publishableKey:string,payload:unknown,request?:typeof fetch):Promise<unknown>;
