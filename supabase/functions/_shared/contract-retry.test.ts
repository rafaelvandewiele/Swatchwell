import {describe,it,expect,vi} from "vitest";
import {retryContractNotices} from "./contract-retry.mjs";
const now=1797081600000,ids=["a","b","c"].map(s=>s.repeat(64));
describe("ticket-worker contract retries",()=>{
 it("limits attempts and sends only frozen rows through the claim RPC",async()=>{
   const rpc=vi.fn().mockResolvedValueOnce({data:ids.map(id=>({id})),error:null})
      .mockResolvedValue({data:{status:"accepted",delivery:"unconfirmed"},error:null});
   const request=vi.fn();
   expect(await retryContractNotices({rpc},"fixture-key",request,now+60000,()=>now)).toEqual({ok:true,attempted:2});
   expect(rpc.mock.calls).toEqual([["list_contract_notice_candidates"],["claim_contract_notice",{p_id:ids[0]}],["claim_contract_notice",{p_id:ids[1]}]]);
   expect(request).not.toHaveBeenCalled();
 });
 it("does not start provider work without time for a bounded send",async()=>{
   const rpc=vi.fn().mockResolvedValue({data:[{id:ids[0]}],error:null}),request=vi.fn();
   expect(await retryContractNotices({rpc},"fixture-key",request,now+12000,()=>now)).toEqual({ok:true,attempted:0});
   expect(rpc).toHaveBeenCalledTimes(1);expect(request).not.toHaveBeenCalled();
 });
 it("signals malformed data or unavailable queue rather than reporting healthy",async()=>{
   for(const data of [null,[{id:"bad"}],[{id:ids[0],private:"do not expose"}],[{id:ids[0]},{id:ids[0]}],Array.from({length:11},()=>({id:ids[0]}))]){
     const rpc=vi.fn().mockResolvedValue({data,error:null}),request=vi.fn();
     expect(await retryContractNotices({rpc},"fixture-key",request,now+60000,()=>now)).toEqual({ok:false,attempted:0});
     expect(request).not.toHaveBeenCalled();
   }
   expect(await retryContractNotices({rpc:vi.fn().mockRejectedValue(Error("offline"))},"fixture-key",vi.fn(),now+60000,()=>now)).toEqual({ok:false,attempted:0});
 });
});
