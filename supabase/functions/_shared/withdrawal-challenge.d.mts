export function validWithdrawalChallengeToken(token:unknown):token is string;
export function verifyWithdrawalChallenge(secret:string,token:unknown,id:string,hostname:string,request?:typeof fetch,now?:number):Promise<"verified"|"invalid"|"unavailable">;
