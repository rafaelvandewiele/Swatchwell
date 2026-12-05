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
