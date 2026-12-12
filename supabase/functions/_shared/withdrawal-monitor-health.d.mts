type Admin={rpc:(name:string)=>PromiseLike<{data:unknown;error:unknown}>};
export function createWithdrawalMonitorHealthHandler(createAdmin:()=>Admin,env:(name:string)=>string|undefined):(req:Request)=>Promise<Response>;
