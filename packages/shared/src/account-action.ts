/**
 * Bind an account-sensitive request to an explicitly verified bearer token.
 * The current-account predicate additionally invalidates an abandoned screen.
 * No token is persisted or logged.
 */
export interface AccountActionAuth {
  getSession(): Promise<{data:{session:{user:{id:string};access_token:string}|null};error:unknown}>;
  getUser(jwt?:string): Promise<{data:{user:{id:string;email_confirmed_at?:string|null;is_anonymous?:boolean}|null};error:unknown}>;
}

export async function verifiedAccountToken(auth:AccountActionAuth,expected:string,isCurrent:()=>boolean=()=>true):Promise<string>{
  if(!expected||!isCurrent())throw new Error("Account changed");
  const {data:{session},error}=await auth.getSession();
  if(error||session?.user.id!==expected||!session.access_token||!isCurrent())throw new Error("Account changed");
  const {data:{user},error:authError}=await auth.getUser(session.access_token);
  if(authError||user?.id!==expected||!user.email_confirmed_at||user.is_anonymous||!isCurrent())throw new Error("Account changed");
  const latest=await auth.getSession();
  if(latest.error||latest.data.session?.user.id!==expected||!isCurrent())throw new Error("Account changed");
  return session.access_token;
}

// The confirmation link may belong to a different account from the active
// browser session. Legacy endpoints return no owner ID. Do not infer it.
export function confirmedDeletionOwner(value:unknown):string|null{
  if(!value||typeof value!=="object"||!("success" in value)||value.success!==true||!("userId" in value))return null;
  return typeof value.userId==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.userId)?value.userId:null;
}

// Unknown or nonterminal Stripe states are not evidence of an expired plan.
export function hasNonterminalSubscription(status:unknown):boolean{
  return status!=="canceled"&&status!=="incomplete_expired";
}
