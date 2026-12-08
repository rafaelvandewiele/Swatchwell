import {describe,it,expect,vi} from "vitest";
import {validWithdrawalChallengeToken,verifyWithdrawalChallenge} from "./withdrawal-challenge.mjs";
const id="c5dfde17-3c46-45cd-8ade-c594e6d3e360",now=Date.parse("2026-12-08T12:00:00Z");
const base={success:true,hostname:"swatchwell.app",action:"withdrawal",cdata:id,challenge_ts:new Date(now-1000).toISOString()};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
describe("withdrawal challenge verification",()=>{
  it("binds the provider token to the exact declaration, action, hostname and time",async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValue(response(base));
    expect(await verifyWithdrawalChallenge("fixture-secret","fixture-token",id,"swatchwell.app",request,now)).toBe("verified");
    expect(request.mock.calls[0][0]).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(request.mock.calls[0][1]).toMatchObject({method:"POST",redirect:"error",body:JSON.stringify({secret:"fixture-secret",response:"fixture-token"})});
    for(const patch of [{hostname:"swatchwell.app.attacker.invalid"},{hostname:"swatchwell.veyca.dev"},{action:"login"},{cdata:"different"},{challenge_ts:new Date(now-300001).toISOString()},{challenge_ts:new Date(now+30001).toISOString()},{challenge_ts:"invalid"},{success:"true"},{success:false}]){
      const fake=vi.fn<typeof fetch>().mockResolvedValue(response({...base,...patch}));
      expect(await verifyWithdrawalChallenge("fixture-secret","fixture-token",id,"swatchwell.app",fake,now)).toBe("invalid");
    }
  });
  it("rejects malformed or oversized tokens before network requests",async()=>{
    const fake=vi.fn<typeof fetch>();
    for(const token of [null,undefined,"","x".repeat(2049),"a b","a\n",42]){
      expect(validWithdrawalChallengeToken(token)).toBe(false);
      expect(await verifyWithdrawalChallenge("fixture-secret",token,id,"swatchwell.app",fake,now)).toBe("invalid");
    }
    expect(fake).not.toHaveBeenCalled();
  });
  it("distinguishes provider outages from a rejected token without accepting either",async()=>{
    for(const r of [response({},503),response(null),response({success:false,"error-codes":["invalid-input-secret"]}),response({success:false,"error-codes":["internal-error"]})]){
      const fake=vi.fn<typeof fetch>().mockResolvedValue(r);
      expect(await verifyWithdrawalChallenge("fixture-secret","token",id,"swatchwell.app",fake,now)).toBe("unavailable");
    }
    const fake=vi.fn<typeof fetch>().mockRejectedValue(new Error("network"));
    expect(await verifyWithdrawalChallenge("fixture-secret","token",id,"swatchwell.app",fake,now)).toBe("unavailable");
  });
});
