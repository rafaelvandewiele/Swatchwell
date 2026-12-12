import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createWithdrawalHandler } from "./handler.ts";

Deno.serve(createWithdrawalHandler(createClient,name=>Deno.env.get(name)));
