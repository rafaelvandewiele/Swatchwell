import {describe,it,expect} from "vitest";
import {pausedCheckout} from "./paused-checkout.mjs";
const endpoint="https://project.invalid/functions/v1/create-checkout-session";
describe("free-first checkout server boundary",()=>{
  it("denies every new POST without inspecting credentials, body or bypass parameters",async()=>{
    for(const url of [endpoint,endpoint+"?enabled=true",endpoint+"?checkout=resume"]){
      const res=pausedCheckout(new Request(url,{method:"POST",headers:{Authorization:"Bearer synthetic","Content-Type":"application/json"},body:"not-json"}));
      expect(res.status).toBe(503);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(await res.json()).toEqual({error:"New Premium subscriptions are temporarily unavailable.",code:"new_checkout_paused"});
    }
  });
  it("preserves preflights for both production domains and never reflects foreign origins",async()=>{
    for(const origin of ["https://swatchwell.app","https://swatchwell.veyca.dev","https://abc.swatchwell.pages.dev","http://localhost:5173"]){
      const res=pausedCheckout(new Request(endpoint,{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST"}}));
      expect(res.status).toBe(204);expect(res.headers.get("Access-Control-Allow-Origin")).toBe(origin);
      expect(res.headers.get("Access-Control-Allow-Methods")).toContain("POST");expect(res.headers.get("Vary")).toBe("Origin");
      expect(await res.text()).toBe("");
    }
    for(const origin of ["null","https://swatchwell.app.attacker.invalid","https://attacker.invalid","http://swatchwell.app"]){
      const res=pausedCheckout(new Request(endpoint,{method:"OPTIONS",headers:{Origin:origin}}));
      expect(res.headers.get("Access-Control-Allow-Origin")).not.toBe(origin);
      expect(res.headers.get("Access-Control-Allow-Origin")).not.toBe("*");
    }
  });
  it("rejects alternative methods",()=>{
    for(const method of ["GET","HEAD","PUT","PATCH","DELETE"]){
      const res=pausedCheckout(new Request(endpoint,{method}));expect(res.status).toBe(405);expect(res.headers.get("Allow")).toBe("POST, OPTIONS");
    }
  });
});
