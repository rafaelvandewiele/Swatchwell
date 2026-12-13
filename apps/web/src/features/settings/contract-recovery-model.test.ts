import {describe,it,expect} from "vitest";
import {parseRecoveryCases} from "./contract-recovery-model";
const row={livemode:false,root_attempt:"a".repeat(64),version:"d551e4e6-17e4-4cc7-9376-75546e17a731",requested_at:"2026-12-12T12:00:00Z",
 reason:"delivery_repaired",old_recipient:"fixture@example.invalid",old_language:"en",old_delivery:"failed",recipient:"fixture@example.invalid",language:"fr",packet_sha256:"b".repeat(64)};
describe("operator recovery request model",()=>{
 it("accepts only validated fields and strips unrelated provider data",()=>{
  expect(parseRecoveryCases([{...row,secret:"not rendered"}])).toEqual({rows:[row],more:false});
  expect(parseRecoveryCases([])).toEqual({rows:[],more:false});
 });
 it("refuses malformed identity, version, mode, recipient, reason, language, hash and dates",()=>{
  for(const change of [{root_attempt:"bad"},{version:"bad"},{livemode:"false"},{recipient:"bad"},{reason:"unknown"},{language:"zz"},{packet_sha256:"bad"},{requested_at:"bad"},{old_delivery:"accepted"}])
   expect(parseRecoveryCases([{...row,...change}])).toBeNull();
  expect(parseRecoveryCases([row,row])).toBeNull();
 });
 it("separates live and sandbox roots and bounds the result page",()=>{
  expect(parseRecoveryCases([row,{...row,livemode:true}])?.rows).toHaveLength(2);
  const page=Array.from({length:51},(_,i)=>({...row,root_attempt:i.toString(16).padStart(64,"0")}));
  expect(parseRecoveryCases(page)).toEqual({rows:page.slice(0,50),more:true});
  expect(parseRecoveryCases([...page,row])).toBeNull();
 });
});
