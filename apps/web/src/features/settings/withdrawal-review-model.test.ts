import {describe,it,expect} from "vitest";
import {parseReviewPage} from "./withdrawal-review-model";
const row={id:"a1752211-9c86-4f4d-8ed7-5c0f5dd9c70a",submitted_at:"2026-12-08T12:00:00Z",language:"nl",consumer_name:"Fixture Consumer",contract_reference:"INV-001",acknowledgement_email:"fixture@example.invalid",receipt_status:"pending",review_status:"pending",reviewed_at:null};
describe("minimal withdrawal review page",()=>{
 it("copies only review fields and supports empty pages",()=>{
   expect(parseReviewPage([])).toEqual({rows:[],more:false});
   expect(parseReviewPage([{...row,receipt_body:"private snapshot",receipt_provider_id:"not needed"}])).toEqual({rows:[row],more:false});
 });
 it("rejects malformed, terminal, duplicated or contradictory rows",()=>{
   for(const data of [null,{},[{...row,id:"bad"}],[row,row],[{...row,submitted_at:"bad"}],[{...row,review_status:"resolved"}],[{...row,review_status:"reviewed"}],[{...row,reviewed_at:row.submitted_at}],[{...row,consumer_name:"bad\nname"}],[{...row,receipt_status:"delivered"}]])expect(parseReviewPage(data)).toBeNull();
 });
 it("retains the independent delivery state without leaking provider metadata",()=>{
   const accepted={...row,receipt_status:"accepted",receipt_delivery_status:"failed",receipt_delivery_changed_at:row.submitted_at,receipt_delivery_followup_at:null};
   expect(parseReviewPage([{...accepted,receipt_provider_id:"private"}])).toEqual({rows:[accepted],more:false});
   expect(parseReviewPage([{...row,receipt_delivery_status:"delivered"}])).toBeNull();
   expect(parseReviewPage([{...accepted,receipt_delivery_status:"unexpected"}])).toBeNull();
   expect(parseReviewPage([{...accepted,review_status:"resolved",reviewed_at:row.submitted_at}])?.rows[0].review_status).toBe("resolved");
   expect(parseReviewPage([{...accepted,review_status:"resolved",reviewed_at:row.submitted_at,receipt_delivery_followup_at:row.submitted_at}])).toBeNull();
   expect(parseReviewPage([{...accepted,receipt_delivery_changed_at:null}])).toBeNull();
 });
 it("returns at most fifty records and a separate next-page indicator",()=>{
   const records=Array.from({length:51},(_,i)=>({...row,id:row.id.slice(0,-2)+i.toString(16).padStart(2,"0")}));
   expect(parseReviewPage(records)).toMatchObject({more:true});
   expect(parseReviewPage(records)?.rows).toHaveLength(50);
   expect(parseReviewPage([...records,{...row}])).toBeNull();
 });
});
