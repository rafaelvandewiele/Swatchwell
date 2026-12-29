import {describe,it,expect} from "vitest";
import {parseContractCases,validEvidenceReference} from "./contract-review-model";
const notice={kind:"notice",id:"a".repeat(64),version:"2026-12-12T12:05:00.123456Z",created_at:"2026-12-12T12:00:00Z",livemode:false,state:"failed",reference:"cs_test_fixture",recipient:"fixture@example.invalid"};
const incident={...notice,kind:"incident",id:"false:evt_fixture",state:"unverified_payment",reference:"sub_fixture",recipient:null};
describe("contract operator queue",()=>{
 it("copies only review data, preserves exact timestamp for optimistic locking, distinguishes sandbox",()=>{
   expect(parseContractCases([{...notice,body:"not needed"},incident])).toEqual({rows:[notice,incident],more:false});
 });
 it("rejects foreign mode, unexpected states and duplicate or malformed cases",()=>{
   for(const rows of [[notice,notice],[{...notice,livemode:true}],[{...notice,state:"delivered"}],[{...notice,recipient:null}],
     [{...incident,recipient:"fixture@example.invalid"}],[{...incident,id:"true:evt_fixture"}],[{...notice,version:"invalid"}],
     [{...notice,version:"2026-12-11T00:00:00Z"}],Array(52).fill(notice)])expect(parseContractCases(rows)).toBeNull();
 });
 it("does not accept multiline evidence or arbitrary notes",()=>{
   expect(validEvidenceReference("CASE-2026-001")).toBe(true);
   for(const v of ["","ab","A B","a\nb","<script>","a".repeat(121)])expect(validEvidenceReference(v)).toBe(false);
 });
});
