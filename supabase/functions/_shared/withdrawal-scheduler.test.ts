import {describe,it,expect,vi} from "vitest";
import {parseWithdrawalSchedulerTicket,withdrawalWorkerConfigured,parseWithdrawalQueueHealth,claimWithdrawalSchedulerTicket,finishWithdrawalSchedulerTicket} from "./withdrawal-scheduler.mjs";
const id="c5dfde17-3c46-45cd-8ade-c594e6d3e360",proof="a".repeat(64),ticket={id,proof};
describe("withdrawal scheduler tickets",()=>{
  it("accepts only a single canonical UUIDv4 and 256-bit lowercase proof",()=>{
    expect(parseWithdrawalSchedulerTicket(id+"."+proof)).toEqual(ticket);
    for(const bad of [null,undefined,"",id+"."+proof+"\n",id+"."+proof.toUpperCase(),id+"."+proof.slice(1),id+"."+proof+","+id+"."+proof,id.replace("-45cd","-15cd")+"."+proof,42])
      expect(parseWithdrawalSchedulerTicket(bad)).toBeNull();
  });
  it("checks configuration presence without returning secrets",()=>{
    const env:Record<string,string|undefined>={WITHDRAWAL_WORKER_SECRET:"x".repeat(64),WITHDRAWAL_TURNSTILE_SECRET:"fixture",SENDER_API_TOKEN:"fixture",WITHDRAWAL_ENABLED:"false",WITHDRAWAL_WORKER_ENABLED:"false"};
    expect(withdrawalWorkerConfigured(name=>env[name])).toBe(true);
    for(const key of Object.keys(env)){const next={...env,[key]:undefined};expect(withdrawalWorkerConfigured(name=>next[name])).toBe(false);}
    expect(withdrawalWorkerConfigured(name=>name==="WITHDRAWAL_WORKER_SECRET"?"short":env[name])).toBe(false);
  });
  it("fails closed on malformed queue counts and retains only aggregate fields",()=>{
    const counts={pending_receipts:2,overdue_receipts:1,pending_review:3};
    expect(parseWithdrawalQueueHealth({...counts,private:"ignored"})).toEqual(counts);
    for(const bad of [null,[],{}, {...counts,overdue_receipts:3},{...counts,pending_receipts:"2"},{...counts,pending_review:-1},{...counts,pending_review:NaN}])
      expect(parseWithdrawalQueueHealth(bad)).toBeNull();
  });
  it("distinguishes rejection, database errors and exact successful claims",async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:false,error:null}).mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:true,error:{}}).mockRejectedValueOnce(Error("offline"));
    expect(await claimWithdrawalSchedulerTicket({rpc},ticket)).toBe("invalid");
    expect(await claimWithdrawalSchedulerTicket({rpc},ticket)).toBe("claimed");
    expect(await claimWithdrawalSchedulerTicket({rpc},ticket)).toBe("unavailable");
    expect(await claimWithdrawalSchedulerTicket({rpc},ticket)).toBe("unavailable");
    expect(rpc.mock.calls[0]).toEqual(["claim_withdrawal_scheduler_ticket",{p_id:id,p_proof:proof}]);
  });
  it("records only bounded aggregate outcome and refuses uncertain completion",async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:false,error:null}).mockRejectedValueOnce(Error("offline"));
    expect(await finishWithdrawalSchedulerTicket({rpc},ticket,"overdue",true,{pending_receipts:2,overdue_receipts:1,pending_review:3})).toBe(true);
    expect(rpc.mock.calls[0]).toEqual(["finish_withdrawal_scheduler_ticket",{p_id:id,p_proof:proof,p_outcome:"overdue",p_configured:true,p_pending:2,p_overdue:1,p_review:3}]);
    expect(await finishWithdrawalSchedulerTicket({rpc},ticket,"disabled",true)).toBe(false);
    expect(await finishWithdrawalSchedulerTicket({rpc},ticket,"failed",false)).toBe(false);
  });
});
