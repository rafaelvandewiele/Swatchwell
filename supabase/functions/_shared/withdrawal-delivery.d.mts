export function usableSigningSecret(secret:unknown):boolean;
export function verifyWithdrawalDelivery(req:Request,secret:unknown,now?:number):Promise<{payload:unknown}|null>;
export type DeliveryArgs={p_provider_id:string;p_email:string;p_sender:string;p_subject:string;p_event:string};
export function withdrawalDeliveryArgs(payload:unknown):DeliveryArgs|null;
type Admin={rpc:(name:string,args:DeliveryArgs)=>PromiseLike<{data:unknown;error:unknown}>};
export function createWithdrawalDeliveryHandler(createAdmin:()=>Admin,env:(name:string)=>string|undefined,clock?:()=>number):(req:Request)=>Promise<Response>;
