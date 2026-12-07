import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://swatchwell.app",
  "https://swatchwell.veyca.dev",
  "http://localhost:5173",
]);

const getCorsHeaders = (origin: string | null) => ({
  ...(origin && allowedOrigins.has(origin)
    ? { "Access-Control-Allow-Origin": origin }
    : {}),
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });

const messages = {
  en: { subject:"Confirm your Swatchwell account deletion", body:"You requested deletion of your Swatchwell account. This link expires in 30 minutes. If you did not make this request, ignore this email.", button:"Confirm account deletion" },
  nl: { subject:"Bevestig de verwijdering van je Swatchwell-account", body:"Je hebt gevraagd om je Swatchwell-account te verwijderen. Deze link verloopt na 30 minuten. Heb je dit niet aangevraagd? Negeer deze e-mail dan.", button:"Accountverwijdering bevestigen" },
  fr: { subject:"Confirmez la suppression de votre compte Swatchwell", body:"Vous avez demandé la suppression de votre compte Swatchwell. Ce lien expire dans 30 minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.", button:"Confirmer la suppression" },
  de: { subject:"Bestätige die Löschung deines Swatchwell-Kontos", body:"Du hast die Löschung deines Swatchwell-Kontos angefordert. Dieser Link läuft in 30 Minuten ab. Falls du diese Anfrage nicht gestellt hast, ignoriere diese E-Mail.", button:"Kontolöschung bestätigen" },
};

const digest = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2,"0")).join("");
};

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const corsHeaders = getCorsHeaders(origin);
  const returnOrigin = origin === "https://swatchwell.app" ? "https://swatchwell.app" : "https://swatchwell.veyca.dev";
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error:"Method not allowed" },405,corsHeaders);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url,service);
  let body: {action?:string;token?:string};
  try { body=await req.json(); } catch { return json({error:"Invalid request"},400,corsHeaders); }

  if(body.action==="request") {
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url,anon,{global:{headers:{Authorization:authHeader}}});
    const {data:{user},error:userError}=await userClient.auth.getUser();
    if(userError || !user) return json({error:"Unauthorized"},401,corsHeaders);
    const apiKey=Deno.env.get("RESEND_API_KEY");
    if(!apiKey) return json({error:"Email provider is not configured"},503,corsHeaders);
    const {data:recent,error:recentError}=await admin.from("account_deletion_requests").select("id").eq("user_id",user.id).gt("created_at",new Date(Date.now()-15*60*1000).toISOString()).limit(1);
    if(recentError) return json({error:"Could not check confirmation requests"},500,corsHeaders);
    if(recent?.length) return json({error:"A confirmation email was already requested recently"},429,corsHeaders);
    const {error:cleanupError}=await admin.from("account_deletion_requests").delete().eq("user_id",user.id);
    if(cleanupError) return json({error:"Could not prepare a new confirmation request"},500,corsHeaders);
    const {data:profile}=await admin.from("profiles").select("language").eq("id",user.id).maybeSingle();
    const language = profile && profile.language in messages ? profile.language as keyof typeof messages : "en";
    const copy=messages[language];
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b)=>b.toString(16).padStart(2,"0")).join("");
    const tokenHash=await digest(token);
    const {error:insertError}=await admin.from("account_deletion_requests").insert({
      user_id:user.id,token_hash:tokenHash,expires_at:new Date(Date.now()+30*60*1000).toISOString()
    });
    if(insertError) return json({error:"Could not create confirmation"},500,corsHeaders);
    const confirmUrl = returnOrigin + "/account-deletion/confirm?token=" + encodeURIComponent(token);
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},
      body:JSON.stringify({
        from:"Swatchwell <swatchwell@veyca.dev>",
        to:[user.email],
        subject:copy.subject,
        html:`<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#243247"><h1>Swatchwell</h1><p>${copy.body}</p><p><a href="${confirmUrl}" style="display:inline-block;padding:13px 18px;background:#243247;color:white;text-decoration:none">${copy.button}</a></p><p style="font-size:12px;color:#777">30 minutes</p></div>`,
      }),
    });
    if(!response.ok) return json({error:"Could not send confirmation email"},502,corsHeaders);
    return json({success:true},200,corsHeaders);
  }

  if(body.action==="confirm") {
    if(typeof body.token!=="string" || body.token.length<32 || body.token.length>200) return json({error:"Invalid token"},400,corsHeaders);
    const tokenHash=await digest(body.token);
    const {data:request,error:requestError}=await admin.from("account_deletion_requests")
      .select("id,user_id,expires_at").eq("token_hash",tokenHash).maybeSingle();
    if(requestError || !request || new Date(request.expires_at).getTime()<Date.now()) return json({error:"Invalid or expired token"},400,corsHeaders);
    const targetUserId=request.user_id;
    const {data:files}=await admin.storage.from("wardrobe-photos").list(targetUserId,{limit:1000});
    if(files?.length) await admin.storage.from("wardrobe-photos").remove(files.map((file)=>targetUserId+"/"+file.name));
    const {error:deleteError}=await admin.auth.admin.deleteUser(targetUserId);
    if(deleteError) return json({error:"Could not delete account"},500,corsHeaders);
    return json({success:true},200,corsHeaders);
  }
  return json({error:"Unsupported action"},400,corsHeaders);
});

