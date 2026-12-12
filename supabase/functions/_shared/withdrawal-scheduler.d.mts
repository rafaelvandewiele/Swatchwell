export type SchedulerTicket={id:string;proof:string};
export type WithdrawalQueueHealth={pending_receipts:number;overdue_receipts:number;pending_review:number};
export type SchedulerOutcome="ok"|"overdue"|"disabled"|"unavailable"|"failed";
type RpcClient={rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>};
export function parseWithdrawalSchedulerTicket(value:unknown):SchedulerTicket|null;
export function withdrawalWorkerConfigured(env:(name:string)=>string|undefined):boolean;
export function parseWithdrawalQueueHealth(data:unknown):WithdrawalQueueHealth|null;
export function claimWithdrawalSchedulerTicket(admin:RpcClient,ticket:SchedulerTicket):Promise<"unavailable"|"claimed"|"invalid">;
export function finishWithdrawalSchedulerTicket(admin:RpcClient,ticket:SchedulerTicket,outcome:SchedulerOutcome,configured:boolean,health?:WithdrawalQueueHealth|null):Promise<boolean>;
