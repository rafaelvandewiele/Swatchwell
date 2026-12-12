import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createAccountDeletionHandler } from "./handler.ts";

Deno.serve(createAccountDeletionHandler(createClient,name=>Deno.env.get(name)));
