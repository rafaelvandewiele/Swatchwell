import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {recoveryArgs,selectRecoveryAttempt,precheckoutDeliveryState,reserveCheckoutBinding} from './contract-recovery.mjs';
const root='a'.repeat(64),next='b'.repeat(64),packet='c'.repeat(64),uid='d551e4e6-17e4-4cc7-9376-75546e17a731',lease='d551e4e6-17e4-4cc7-9376-75546e17a732';
const owner={livemode:false,user_id:uid,customer_id:'cus_fixture'};
const args=recoveryArgs(root,owner,lease,'fixture@example.invalid','nl',packet);
const form=()=>new URLSearchParams({customer:owner.customer_id,client_reference_id:uid,locale:'nl','metadata[user_id]':uid,'metadata[contract_attempt]':next,'metadata[contract_sha256]':packet,'subscription_data[metadata][user_id]':uid,'subscription_data[metadata][contract_attempt]':next,'subscription_data[metadata][contract_sha256]':packet});
const rpc=(data,error=null)=>({rpc:async()=>({data,error})});
test('validates root, owner, lease, recipient, language and digest',()=>{
 assert.equal(args.p_root,root);assert.equal(args.p_lease,lease);assert.equal(args.p_livemode,false);
 for(const a of [[null,owner,lease,'fixture@example.invalid','nl',packet],[root,{...owner,livemode:null},lease,'fixture@example.invalid','nl',packet],[root,owner,'bad','fixture@example.invalid','nl',packet],[root,owner,lease,'bad','nl',packet],[root,owner,lease,'fixture@example.invalid','zz',packet],[root,owner,lease,'fixture@example.invalid','nl','bad']])assert.equal(recoveryArgs(...a),null);
});
test('selects only the DB-authorized generation without changing root',async()=>{
 let seen;const admin={rpc:async(name,value)=>{seen=[name,value];return {data:{status:'selected',attempt:next},error:null};}};
 assert.deepEqual(await selectRecoveryAttempt(admin,args),{status:'selected',attempt:next});
 assert.deepEqual(seen,['select_contract_checkout_attempt',args]);assert.equal(args.p_root,root);
 assert.deepEqual(await selectRecoveryAttempt(rpc({status:'recovery_required'}),args),{status:'recovery_required'});
 for(const data of [null,{status:'selected',attempt:'bad'},{status:'conflict'}])assert.deepEqual(await selectRecoveryAttempt(rpc(data),args),{status:'unverified'});
});
test('distinguishes terminal failure and exhaustion from pending or delivery',async()=>{
 for(const value of ['pending','delivered','failed','exhausted'])assert.equal(await precheckoutDeliveryState(rpc(value),args,next),value);
 assert.equal(await precheckoutDeliveryState(rpc('accepted'),args,next),'unverified');
 assert.equal(await precheckoutDeliveryState(rpc('delivered','error'),args,next),'unverified');
});
test('binds exact form serialization to the original root before Stripe',async()=>{
 const f=form();let seen;const admin={rpc:async(name,value)=>{seen=[name,value];return {data:'reserved',error:null};}};
 assert.equal(await reserveCheckoutBinding(admin,args,next,f),true);
 assert.deepEqual(seen,['reserve_contract_checkout_binding',{...args,p_attempt:next,p_form_sha256:createHash('sha256').update(f.toString()).digest('hex')}]);
 assert.equal(await reserveCheckoutBinding(rpc('conflict'),args,next,f),false);
 assert.equal(await reserveCheckoutBinding(rpc('reserved','error'),args,next,f),false);
});
test('rejects duplicate or mismatched bindings without any RPC',async()=>{
 let calls=0;const admin={rpc:async()=>{calls++;return {data:'reserved',error:null};}};
 for(const [k,v] of [['metadata[contract_attempt]',root],['metadata[contract_sha256]',root],['metadata[user_id]',lease],['customer','cus_other'],['locale','fr'],['subscription_data[metadata][contract_attempt]',root]]){const f=form();f.set(k,v);assert.equal(await reserveCheckoutBinding(admin,args,next,f),false);}
 const f=form();f.append('locale','nl');assert.equal(await reserveCheckoutBinding(admin,args,next,f),false);assert.equal(calls,0);
});
test('transport uncertainty never becomes an authorization',async()=>{
 const admin={rpc:async()=>{throw new Error('offline');}};
 assert.deepEqual(await selectRecoveryAttempt(admin,args),{status:'unverified'});
 assert.equal(await precheckoutDeliveryState(admin,args,next),'unverified');
 assert.equal(await reserveCheckoutBinding(admin,args,next,form()),false);
});
