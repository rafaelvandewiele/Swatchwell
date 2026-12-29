import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createPortalHandler } from "./handler.ts";

Deno.serve(createPortalHandler(createClient,name=>Deno.env.get(name)));
