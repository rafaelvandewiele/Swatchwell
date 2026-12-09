import { createActiveImportHandler } from "./handler.ts";

Deno.serve(createActiveImportHandler({
  projectUrl: Deno.env.get("SUPABASE_URL"),
  anonKey: Deno.env.get("SUPABASE_ANON_KEY"),
  serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
}));
