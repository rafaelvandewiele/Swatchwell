export interface SenderBodyInput {to:string;subject:string;text?:string;html?:string}
export const senderFrom:Readonly<{email:string;name:string}>;
export function createSenderBody(input:SenderBodyInput):string;
export function validSenderBody(serialized:string,recipient?:string):boolean;
export function dispatchSenderEmail(senderKey:string,body:string,idempotencyKey:string,request?:typeof fetch):Promise<string|null>;
