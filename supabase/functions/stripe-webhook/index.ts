import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createWebhookHandler } from "./handler.ts";

Deno.serve(createWebhookHandler(createClient,name=>Deno.env.get(name)));
