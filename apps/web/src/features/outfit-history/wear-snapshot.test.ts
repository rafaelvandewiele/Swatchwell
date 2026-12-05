import {describe,it,expect} from "vitest";
import {beginWearRead,invalidateWear,beginWearMutation,finishWearMutation,acceptWearRead,type WearScopeState} from "./wear-snapshot.mjs";
const old={account:"a",revision:0,rows:[]},next={account:"a",revision:1,rows:[]};
function scope():WearScopeState<typeof old>{return {snapshot:null,pending:false,busy:false,generation:0};}
describe("wear snapshot lifecycle",()=>{
 it("binds a mutation to the exact rendered snapshot and rejects duplicate clicks",()=>{
  const s=scope();expect(acceptWearRead(s,beginWearRead(s),0,0,old)).toBe(true);
  expect(beginWearMutation(s,{...old})).toBe(false);expect(beginWearMutation(s,old)).toBe(true);
  expect(beginWearMutation(s,old)).toBe(false);
 });
 it("does not lose realtime events received during a post-mutation refresh",()=>{
  const s=scope();s.snapshot=old;beginWearMutation(s,old);
  expect(invalidateWear(s)).toBe(false);expect(s.pending).toBe(true);
  const read=beginWearRead(s);expect(s.pending).toBe(false);
  expect(invalidateWear(s)).toBe(false);expect(s.pending).toBe(true);
  expect(acceptWearRead(s,read,1,1,next)).toBe(true);
  expect(finishWearMutation(s)).toBe(true);
  expect(invalidateWear(s)).toBe(true);expect(s.snapshot).toBeNull();
  expect(acceptWearRead(s,read,1,1,next)).toBe(false);
 });
 it("rejects mixed revisions and superseded reads; never upgrades a stale handler",()=>{
  const s=scope(),read=beginWearRead(s);
  expect(acceptWearRead(s,read,0,1,old)).toBe(false);
  const newer=beginWearRead(s);
  expect(acceptWearRead(s,read,0,0,old)).toBe(false);
  expect(acceptWearRead(s,newer,1,1,next)).toBe(true);
  expect(beginWearMutation(s,old)).toBe(false);
  expect(beginWearMutation(s,next)).toBe(true);
  expect(finishWearMutation(s)).toBe(false);
 });
});
