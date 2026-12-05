import {describe,it,expect,vi} from "vitest";
import {sendWithdrawalAcknowledgement,declarationFromRow,withdrawalArgs} from "./withdrawal-outbox.mjs";
const payload={id:"12d708f0-c353-4ec1-9af0-47f81c2f115e",language:"nl",name:"Test Consumer",contract:"INV-001",email:"test@example.invalid",confirmed:true};
const stamp="2026-12-05T12:00:00.000Z";
const claimed={status:"claimed",claim:"2026-12-05T12:00:01.123456Z"};
describe("withdrawal outbox",()=>{
  it("uses the same receipt timestamp, provider idempotency key and exact claim",async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:claimed,error:null}).mockResolvedValueOnce({data:true,error:null});
    const request=vi.fn().mockResolvedValue({ok:true,json:async()=>({id:"email_fixture"})});
    expect(await sendWithdrawalAcknowledgement({rpc},"test_key",payload,stamp,request)).toBe("accepted");
    expect(rpc.mock.calls[0]).toEqual(["claim_withdrawal_receipt",withdrawalArgs(payload)]);
    const options=request.mock.calls[0][1];
    expect(options.headers["Idempotency-Key"]).toBe("swatchwell-withdrawal-"+payload.id);
    expect(JSON.parse(options.body).text).toContain(stamp);
    expect(JSON.parse(options.body).to).toEqual([payload.email]);
    expect(rpc.mock.calls[1]).toEqual(["finish_withdrawal_receipt",{p_id:payload.id,p_claim:claimed.claim,p_provider_id:"email_fixture"}]);
  });
  it("never sends an email when already accepted or no lease is obtained",async()=>{
    for(const status of ["accepted","pending","conflict"]){
      const request=vi.fn();
      expect(await sendWithdrawalAcknowledgement({rpc:vi.fn().mockResolvedValue({data:{status},error:null})},"test_key",payload,stamp,request)).toBe(status==="accepted"?"accepted":"pending");
      expect(request).not.toHaveBeenCalled();
    }
  });
  it("keeps the original declaration pending on a network or marker error",async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:claimed,error:null}).mockResolvedValueOnce({data:false,error:null});
    expect(await sendWithdrawalAcknowledgement({rpc},"test_key",payload,stamp,vi.fn().mockResolvedValue({ok:true,json:async()=>({id:"email_fixture"})}))).toBe("pending");
    expect(await sendWithdrawalAcknowledgement({rpc:vi.fn().mockResolvedValue({data:claimed,error:null})},"test_key",payload,stamp,vi.fn().mockRejectedValue(new Error()))).toBe("pending");
  });
  it("refuses malformed stored rows without contacting providers",()=>{
    const row={id:payload.id,language:payload.language,consumer_name:payload.name,contract_reference:payload.contract,acknowledgement_email:payload.email,submitted_at:stamp};
    expect(declarationFromRow(row)).toEqual({payload,submittedAt:stamp});
    expect(declarationFromRow({...row,submitted_at:"invalid"})).toBeNull();
    expect(declarationFromRow({...row,acknowledgement_email:"invalid"})).toBeNull();
  });
});
