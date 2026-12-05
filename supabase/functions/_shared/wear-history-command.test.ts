import {describe,it,expect} from "vitest";
import {parseWearCommand,wearRpcArgs,validateWearResult} from "./wear-history-command.mjs";
const uid="8ba153e0-9c70-4ff0-8ff1-f3c799d4fa01",entry="8ba153e0-9c70-4ff0-8ff1-f3c799d4fb01";
const basic={expectedUserId:uid,expectedRevision:0},add={...basic,action:"outfit_add",entryId:entry,itemIds:["a","b"],name:"Test",wornOn:"2026-02-28"};
describe("wear history command boundary",()=>{
 it("accepts every supported exact command shape",()=>{
  for(const command of [add,{action:"revision",expectedUserId:uid},{...basic,action:"manual_add",itemIds:["a"],wornOn:"2024-02-29"},{...basic,action:"outfit_move",entryId:entry,wornOn:"2026-02-28"},{...basic,action:"outfit_remove",entryId:entry},{...basic,action:"garment_remove",entryId:entry},{...basic,action:"garment_reset"}])expect(parseWearCommand(command)).not.toBeNull();
 });
 it("rejects malformed, oversized, duplicate or unrecognised values and injected actor IDs",()=>{
  for(const change of [{expectedUserId:"bad"},{expectedRevision:-1},{expectedRevision:1.5},{expectedRevision:"0"},{expectedRevision:Number.MAX_SAFE_INTEGER+1},{wornOn:"2026-02-30"},{wornOn:"0000-01-01"},{wornOn:"2026-2-2"},{itemIds:[]},{itemIds:["a","a"]},{itemIds:[" "]},{itemIds:["a\nb"]},{itemIds:Array(65).fill("a")},{name:"x".repeat(2001)},{entryId:"bad"},{actorId:uid},{action:"constructor"},{action:"garment_reset"}])expect(parseWearCommand({...add,...change})).toBeNull();
  expect(parseWearCommand({...basic,action:"manual_add",itemIds:["a","b"],wornOn:"2026-01-01"})).toBeNull();
 });
 it("does not construct privileged arguments for a different verified account",()=>{
  const cmd=parseWearCommand(add)!;
  expect(wearRpcArgs(cmd,"8ba153e0-9c70-4ff0-8ff1-f3c799d4fa02")).toBeNull();
  expect(wearRpcArgs(cmd,uid)?.args).toMatchObject({p_actor_id:uid,p_expected_user_id:uid,p_expected_revision:0,p_entry_id:entry});
 });
 it("accepts only canonical results bound to the exact mutation",()=>{
  const cmd=parseWearCommand(add)!;
  expect(validateWearResult(cmd,{status:"applied",revision:1,entry_id:entry,legacy_preserved:false})).toMatchObject({entryId:entry,revision:1});
  expect(validateWearResult(cmd,{status:"applied",revision:1,entry_id:uid,legacy_preserved:false})).toBeNull();
  expect(validateWearResult(cmd,{status:"applied",revision:2,entry_id:entry,legacy_preserved:false})).toBeNull();
  expect(validateWearResult(cmd,{status:"conflict",revision:4})).toMatchObject({status:"conflict",revision:4});
  expect(validateWearResult({action:"revision"},0)).toEqual({status:"ok",revision:0});
  expect(validateWearResult({action:"revision"},"0")).toBeNull();
 });
});


describe("weekly and cursor command boundaries",()=>{
 const plan="8ba153e0-9c70-4ff0-8ff1-f3c799d4fa10";
 const mark={...basic,action:"planner_mark",planId:plan,planRevision:4,entryId:entry,itemIds:["a","b"],name:"Test",wornOn:"2026-02-28"};
 const page={action:"page",expectedUserId:uid,kind:"garment",expectedRevision:null,afterId:null};
 it("binds the day command to both plan and wear revisions",()=>{
  const parsed=parseWearCommand(mark)!;
  expect(wearRpcArgs(parsed,uid)).toMatchObject({name:"mutate_weekly_plan_wear",args:{p_plan_id:plan,p_plan_revision:4,p_expected_revision:0,p_entry_id:entry,p_action:"planner_mark"}});
  for(const change of [{planId:"bad"},{planRevision:-1},{planRevision:1.5},{itemIds:["a","a"]},{wornOn:"2026-02-30"}])expect(parseWearCommand({...mark,...change})).toBeNull();
  const undo=parseWearCommand({...basic,action:"planner_undo",planId:plan,planRevision:5,wornOn:"2026-02-28"})!;
  expect(wearRpcArgs(undo,uid)?.args).toMatchObject({p_entry_id:null,p_item_ids:null,p_name:null});
  expect(validateWearResult(undo,{status:"applied",revision:1,entry_id:null,legacy_preserved:true})).toMatchObject({legacyPreserved:true});
 });
 it("requires a revision and cursor together; rejects cross-account RPC binding",()=>{
  const parsed=parseWearCommand(page)!;
  expect(wearRpcArgs(parsed,uid)).toMatchObject({name:"wear_history_page",args:{p_kind:"garment",p_expected_revision:null,p_after_id:null}});
  expect(wearRpcArgs(parsed,plan)).toBeNull();
  for(const change of [{afterId:entry},{expectedRevision:0},{kind:"unknown"},{expectedRevision:0,afterId:"bad"}])expect(parseWearCommand({...page,...change})).toBeNull();
  expect(parseWearCommand({...page,expectedRevision:0,afterId:entry})).not.toBeNull();
 });
 it("refuses inconsistent and non-progressing page responses",()=>{
  const parsed=parseWearCommand({...page,expectedRevision:3,afterId:entry})!;
  const row={id:plan,item_id:"garment",worn_on:"2026-02-28"};
  const good={status:"ok",revision:3,rows:[{...row,id:"ffffffff-ffff-4fff-8fff-ffffffffffff"}],next_after_id:null};
  expect(validateWearResult(parsed,good)).toMatchObject({status:"ok",revision:3,nextAfterId:null});
  expect(validateWearResult(parsed,{...good,revision:4})).toBeNull();
  expect(validateWearResult(parsed,{...good,rows:[row]})).toBeNull();
  expect(validateWearResult(parsed,{...good,next_after_id:good.rows[0].id})).toBeNull();
  expect(validateWearResult(parsed,{...good,rows:[good.rows[0],good.rows[0]]})).toBeNull();
  expect(validateWearResult(parsed,{status:"conflict",revision:4})).toMatchObject({status:"conflict",revision:4});
 });
});
