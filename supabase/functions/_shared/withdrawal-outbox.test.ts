import {describe,it,expect,vi} from "vitest";
import {sendWithdrawalAcknowledgement,declarationFromRow,withdrawalArgs} from "./withdrawal-outbox.mjs";
import {receiptText,withdrawalCopy} from "./withdrawal.mjs";
const payload={id:"12d708f0-c353-4ec1-9af0-47f81c2f115e",language:"nl",name:"Test Consumer",contract:"INV-001",email:"test@example.invalid",confirmed:true};
const stamp="2026-12-05T12:00:00.000Z";
const receiptBody=JSON.stringify({from:{email:"no-reply@swatchwell.app",name:"Swatchwell"},to:{email:payload.email},subject:withdrawalCopy.nl.subject,text:receiptText(payload,stamp,withdrawalCopy)});
const claimed={status:"claimed",claim:"2026-12-05T12:00:01.123456Z",receipt_body:receiptBody};
describe("withdrawal outbox",()=>{
  it("uses the same receipt timestamp, provider idempotency key and exact claim",async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:claimed,error:null}).mockResolvedValueOnce({data:true,error:null});
    const request=vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,message:"Email sent",emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"})});
    expect(await sendWithdrawalAcknowledgement({rpc},"fixture-sender-token",payload,stamp,request)).toBe("accepted");
    expect(rpc.mock.calls[0]).toEqual(["claim_withdrawal_receipt",{...withdrawalArgs(payload),p_receipt_body:receiptBody}]);
    const options=request.mock.calls[0][1];
    expect(options.headers["Idempotency-Key"]).toBe("swatchwell-withdrawal-"+payload.id);
    expect(JSON.parse(options.body).text).toContain(stamp);
    expect(JSON.parse(options.body).to).toEqual({email:payload.email});
    expect(rpc.mock.calls[1]).toEqual(["finish_withdrawal_receipt",{p_id:payload.id,p_claim:claimed.claim,p_provider_id:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"}]);
  });
  it("reuses the exact stored provider body when receipt copy changes between retries",async()=>{
    const storedBody=JSON.stringify({...JSON.parse(receiptBody),subject:"Previously saved subject",text:"Previously saved receipt"});
    const rpc=vi.fn().mockResolvedValueOnce({data:{...claimed,receipt_body:storedBody},error:null}).mockResolvedValueOnce({data:true,error:null});
    const request=vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,message:"Email sent",emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"})});
    expect(await sendWithdrawalAcknowledgement({rpc},"fixture-sender-token",payload,stamp,request)).toBe("accepted");
    expect(rpc.mock.calls[0][1].p_receipt_body).toBe(receiptBody);
    expect(request.mock.calls[0][1].body).toBe(storedBody);
    expect(request.mock.calls[0][1].headers["Idempotency-Key"]).toBe("swatchwell-withdrawal-"+payload.id);
  });
  it("does not send an absent, malformed or misaddressed persisted body",async()=>{
    for(const body of [undefined,"not json",JSON.stringify({...JSON.parse(receiptBody),to:["other@example.invalid"]}),
      JSON.stringify({...JSON.parse(receiptBody),from:{email:"other@example.invalid",name:"Other"}}),
      JSON.stringify({...JSON.parse(receiptBody),bcc:["other@example.invalid"]}),
      JSON.stringify({...JSON.parse(receiptBody),subject:"invalid\nsubject"})]){
      const request=vi.fn();
      const rpc=vi.fn().mockResolvedValue({data:{...claimed,receipt_body:body},error:null});
      expect(await sendWithdrawalAcknowledgement({rpc},"fixture-sender-token",payload,stamp,request)).toBe("pending");
      expect(request).not.toHaveBeenCalled();
    }
  });
  it("never sends an email when already accepted or no lease is obtained",async()=>{
    for(const status of ["accepted","pending","conflict"]){
      const request=vi.fn();
      expect(await sendWithdrawalAcknowledgement({rpc:vi.fn().mockResolvedValue({data:{status},error:null})},"fixture-sender-token",payload,stamp,request)).toBe(status==="accepted"?"accepted":"pending");
      expect(request).not.toHaveBeenCalled();
    }
  });
  it("keeps the original declaration pending on a network or marker error",async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:claimed,error:null}).mockResolvedValueOnce({data:false,error:null});
    expect(await sendWithdrawalAcknowledgement({rpc},"fixture-sender-token",payload,stamp,vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,message:"Email sent",emailId:"ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ"})}))).toBe("pending");
    expect(await sendWithdrawalAcknowledgement({rpc:vi.fn().mockResolvedValue({data:claimed,error:null})},"fixture-sender-token",payload,stamp,vi.fn().mockRejectedValue(new Error()))).toBe("pending");
  });
  it("refuses malformed stored rows without contacting providers",()=>{
    const row={id:payload.id,language:payload.language,consumer_name:payload.name,contract_reference:payload.contract,acknowledgement_email:payload.email,submitted_at:stamp};
    expect(declarationFromRow(row)).toEqual({payload,submittedAt:stamp});
    expect(declarationFromRow({...row,submitted_at:"invalid"})).toBeNull();
    expect(declarationFromRow({...row,acknowledgement_email:"invalid"})).toBeNull();
  });
});
