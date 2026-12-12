import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createWithdrawalWorker } from "./handler.ts";

Deno.serve(createWithdrawalWorker(createClient,name=>Deno.env.get(name)));
