import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createAdminSubscriptionHandler } from "./handler.ts";

Deno.serve(createAdminSubscriptionHandler(createClient,name=>Deno.env.get(name)));
