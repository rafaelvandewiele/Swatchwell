import {createClient} from "@supabase/supabase-js";
import {describe,it,expect,vi} from "vitest";

describe("pinned Supabase SDK transport",()=>{
 it("sends the supplied bearer for Data API calls without using a persisted auth session",async()=>{
   const fetcher=vi.fn(async(_input:RequestInfo|URL,_init?:RequestInit)=>new Response("[]",{status:200,headers:{"Content-Type":"application/json"}}));
   const client=createClient("https://swatchwell-fixture.invalid","fixture-key",{accessToken:async()=>"fixed-owner-token",global:{fetch:fetcher}});
   const {error}=await client.from("user_style_data").select("user_id").eq("user_id","fixture-owner");
   expect(error).toBeNull();expect(fetcher).toHaveBeenCalledTimes(1);
   const [input,init]=fetcher.mock.calls[0];
   const headers=new Headers(init?.headers??(input instanceof Request?input.headers:undefined));
   expect(headers.get("authorization")).toBe("Bearer fixed-owner-token");
 });
 it("does not automatically repeat an unsafe profile mutation on a temporary upstream response",async()=>{
   const fetcher=vi.fn(async(_input:RequestInfo|URL,_init?:RequestInit)=>new Response(JSON.stringify({message:"Temporarily unavailable",code:"503",details:null,hint:null}),{status:503,headers:{"Content-Type":"application/json"}}));
   const client=createClient("https://swatchwell-fixture.invalid","fixture-key",{accessToken:async()=>"fixed-owner-token",global:{fetch:fetcher}});
   const {error}=await client.rpc("save_my_style_profile",{p_account_id:"fixture-owner"});
   expect(error).toBeTruthy();expect(fetcher).toHaveBeenCalledTimes(1);
   expect(fetcher.mock.calls[0][1]?.method).toBe("POST");
 });
});
