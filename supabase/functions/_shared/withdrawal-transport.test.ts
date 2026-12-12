import { describe,it,expect,vi } from "vitest";
import { withdrawalCorsHeaders,submitPublicWithdrawal,fetchWithdrawalAvailability } from "./withdrawal-transport.mjs";
describe("withdrawal transport",()=>{
  it("allows both exact production origins and only an explicit loopback test origin",()=>{
    for(const origin of ["https://swatchwell.app","https://swatchwell.veyca.dev"])expect(withdrawalCorsHeaders(origin)?.["Access-Control-Allow-Origin"]).toBe(origin);
    for(const origin of ["null","https://swatchwell.app.attacker.invalid","http://swatchwell.app","https://other.invalid","http://localhost:5173"])expect(withdrawalCorsHeaders(origin)).toBeNull();
    expect(withdrawalCorsHeaders("http://localhost:5173","http://localhost:5173")?.["Access-Control-Allow-Origin"]).toBe("http://localhost:5173");
    expect(withdrawalCorsHeaders("https://other.invalid","https://other.invalid")).toBeNull();
    expect(withdrawalCorsHeaders("")?.["Access-Control-Allow-Origin"]).toBeUndefined();
  });
  it("checks availability anonymously without accepting a malformed or failed response",async()=>{
    const request=vi.fn<typeof fetch>();
    request.mockResolvedValueOnce(new Response(JSON.stringify({available:true})));
    expect(await fetchWithdrawalAvailability("https://project.supabase.co","sb_publishable_fixture",request)).toBe(true);
    expect(request.mock.calls[0][1]).toMatchObject({method:"GET",credentials:"omit",cache:"no-store",redirect:"error"});
    for(const response of [new Response(JSON.stringify({available:"true"})),new Response("unavailable",{status:503}),new Response("not JSON")]){
      request.mockResolvedValueOnce(response);
      expect(await fetchWithdrawalAvailability("https://project.supabase.co","sb_publishable_fixture",request)).toBe(false);
    }
    request.mockClear();
    expect(await fetchWithdrawalAvailability("https://attacker.invalid","sb_publishable_fixture",request)).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
  it("submits without an account token, cookies or redirects",async()=>{
    const payload={id:"synthetic"};
    const request=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({id:payload.id}),{status:200}));
    expect(await submitPublicWithdrawal("https://project.supabase.co","sb_publishable_fixture",payload,"test-challenge",request)).toEqual({id:payload.id});
    const [url,init]=request.mock.calls[0];
    expect(String(url)).toBe("https://project.supabase.co/functions/v1/submit-withdrawal");
    expect(init).toMatchObject({method:"POST",credentials:"omit",cache:"no-store",redirect:"error",body:JSON.stringify({declaration:payload,challenge:"test-challenge"})});
    expect(new Headers(init?.headers).get("apikey")).toBe("sb_publishable_fixture");
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  });
  it("rejects unsafe configuration and non-success responses",async()=>{
    const request=vi.fn<typeof fetch>();
    for(const base of ["http://external.invalid","https://external.invalid","https://project.supabase.co.attacker.invalid","https://project.supabase.co:444","https://user:pass@project.supabase.co","https://project.supabase.co/another-path","https://project.supabase.co/?x=1"])
      await expect(submitPublicWithdrawal(base,"sb_publishable_fixture",{},"test-challenge",request)).rejects.toThrow();
    const jwt=(role:string)=>"eyJhbGciOiJIUzI1NiJ9."+Buffer.from(JSON.stringify({role})).toString("base64url")+".fixture";
    for(const key of ["","sb_secret_fixture","unexpected",jwt("service_role"),jwt("authenticated")])await expect(submitPublicWithdrawal("https://project.supabase.co",key,{},"test-challenge",request)).rejects.toThrow();
    await expect(submitPublicWithdrawal("https://project.supabase.co","sb_publishable_fixture",{},"",request)).rejects.toThrow("verification required");
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValueOnce(new Response(JSON.stringify({ok:true}),{status:200}));
    expect(await submitPublicWithdrawal("https://project.supabase.co",jwt("anon"),{},"test-challenge",request)).toEqual({ok:true});
    request.mockResolvedValue(new Response("unavailable",{status:503}));
    await expect(submitPublicWithdrawal("https://project.supabase.co","sb_publishable_fixture",{},"test-challenge",request)).rejects.toThrow("not confirmed");
  });
});
