import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {createWithdrawalMonitorHealthHandler} from "../_shared/withdrawal-monitor-health.mjs";
Deno.serve(createWithdrawalMonitorHealthHandler(()=>{
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)throw Error("unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
},name=>Deno.env.get(name)));
