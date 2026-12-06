export type WearScopeState<T>={snapshot:T|null;pending:boolean;busy:boolean;generation:number};
export function beginWearRead<T>(scope:WearScopeState<T>):number;
export function invalidateWear<T>(scope:WearScopeState<T>):boolean;
export function beginWearMutation<T>(scope:WearScopeState<T>,snapshot:T|null):boolean;
export function finishWearMutation<T>(scope:WearScopeState<T>):boolean;
export function acceptWearRead<T>(scope:WearScopeState<T>,generation:number,before:number,after:number,snapshot:T):boolean;
