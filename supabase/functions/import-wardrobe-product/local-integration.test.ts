import { jpegFixture } from "./image-fixtures";
import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { createImportHandler as createWithRights } from "./handler";
import { normalizeImportedProduct } from "@swatchwell/shared";

// Runs exclusively against a disposable local Supabase stack, never a cloud project.
describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION !== "1")("local Supabase garment import", () => {
  it("uses actual Auth, Postgres quotas, private photo storage and wardrobe persistence", async () => {
    const projectUrl = process.env.SWATCHWELL_LOCAL_URL!;
    const anonKey = process.env.SWATCHWELL_LOCAL_ANON_KEY!;
    const serviceKey = process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
    const host = new URL(projectUrl);
    expect(["localhost", "127.0.0.1", "[::1]"]).toContain(host.hostname);
    expect(anonKey).toBeTruthy();
    expect(serviceKey).toBeTruthy();
    const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
    const admin = createClient(projectUrl, serviceKey, options);
    const clients = [createClient(projectUrl, anonKey, options), createClient(projectUrl, anonKey, options)];
    const ids: string[] = [];
    const tokens: string[] = [];
    for (const [i, client] of clients.entries()) {
      // The local admin endpoint creates an already-confirmed user and sends no email.
      const email = "wardrobe-test-" + i + "-" + crypto.randomUUID() + "@example.com";
      const password = "LocalOnly-" + crypto.randomUUID() + "!";
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const session = await client.auth.signInWithPassword({ email, password });
      expect(session.error).toBeNull();
      ids.push(session.data.user!.id);
      tokens.push(session.data.session!.access_token);
    }
    const [client, other] = clients;
    const url = "https://www.charlestyrwhitt.com/eu/shirt.html";
    const imageUrl = "https://www.charlestyrwhitt.com/front.jpg";
    // A valid small PNG fixture; no external retailer or personal image is accessed.
    const jpeg = jpegFixture();
    let retailerRequests = 0;
    const fetcher: typeof fetch = async (input, init) => {
      const target = new URL(String(input));
      if (target.origin === host.origin) return fetch(input, init);
      expect(new Headers(init?.headers).get("authorization")).toBeNull();
      expect(new Headers(init?.headers).get("apikey")).toBeNull();
      retailerRequests++;
      if (target.href === url) return new Response('<script type="application/ld+json">' + JSON.stringify({
        "@type":"Product", name:"Blue striped Oxford shirt", color:"Light blue / white", brand:"Test retailer", image:imageUrl,
      }) + "</script>", {headers:{"content-type":"text/html"}});
      if (target.href === imageUrl) return new Response(new Uint8Array(jpeg), {headers:{"content-type":"image/jpeg"}});
      throw new Error("Unexpected external request");
    };
    const handler = createImportHandler({projectUrl, anonKey, serviceKey}, fetcher);
    const makeRequest = (token?: string) => new Request(projectUrl+"/functions/v1/import-wardrobe-product", {
      method:"POST", headers:{"content-type":"application/json", ...(token ? {authorization:"Bearer "+token}: {})}, body:JSON.stringify({url,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true}),
    });
    expect((await handler(makeRequest())).status).toBe(401);
    expect(retailerRequests).toBe(0);
    const response = await handler(makeRequest(tokens[0]));
    expect(response.status).toBe(200);
    const product = normalizeImportedProduct(await response.json());
    expect(product).toMatchObject({name:"Blue striped Oxford shirt", category:"Shirts", colors:["#A9C9E9","#FFFFFF"], pattern:"striped", sourceUrl:url, image:{contentType:"image/jpeg"}});
    expect(retailerRequests).toBe(2);

    const itemId = crypto.randomUUID();
    const path = ids[0]+"/"+itemId;
    const image = new Uint8Array(Buffer.from(product!.image!.base64, "base64"));
    const upload = await client.storage.from("wardrobe-photos").upload(path, image, {contentType:"image/jpeg",upsert:true});
    expect(upload.error).toBeNull();
    const item = {id:itemId, name:product!.name, category:product!.category, brand:product!.brand, color:product!.colors[0], extraColors:product!.colors.slice(1), pattern:product!.pattern, sourceUrl:product!.sourceUrl, imageKey:path, notes:"", createdAt:Date.now()};
    const saved = await client.from("user_style_data").insert({user_id:ids[0],wardrobe:[item]});
    expect(saved.error).toBeNull();
    const read = await client.from("user_style_data").select("wardrobe").eq("user_id",ids[0]).single();
    expect(read.error).toBeNull();
    expect(read.data!.wardrobe[0]).toMatchObject(item);
    const signed = await client.storage.from("wardrobe-photos").createSignedUrl(path,60);
    expect(signed.error).toBeNull();
    expect(signed.data?.signedUrl).toBeTruthy();
    const blockedRead = await other.from("user_style_data").select("wardrobe").eq("user_id",ids[0]).maybeSingle();
    expect(blockedRead.data).toBeNull();
    const blockedPhoto = await other.storage.from("wardrobe-photos").createSignedUrl(path,60);
    expect(blockedPhoto.error).not.toBeNull();
    const forbiddenQuota = await client.rpc("reserve_wardrobe_import",{p_user_id:ids[0]});
    expect(forbiddenQuota.error).not.toBeNull();
    for(let i=0;i<14;i++){
      const allowed=await admin.rpc("reserve_wardrobe_import",{p_user_id:ids[0]});
      expect(allowed.error).toBeNull();
      expect(allowed.data).toBe(true);
    }
    const limited=await handler(makeRequest(tokens[0]));
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({error:"daily_limit"});
    expect(retailerRequests).toBe(2);
  }, 60_000);
});


// Synthetic local fixtures only. The production index never passes this permission.
function createImportHandler(config:Parameters<typeof createWithRights>[0],fetcher:typeof fetch){return createWithRights(config,fetcher,()=>true);}
