import {describe,it,expect,vi} from "vitest";
import {createSenderBody,dispatchSenderEmail,validSenderBody} from "./sender-api.mjs";
const token="fixture-sender-token",recipient="fixture@example.invalid";
const message=createSenderBody({to:recipient,subject:"Fixture",text:"Exact frozen text"});
const providerId="ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ";
describe("Sender transactional transport",()=>{
  it("sends the exact frozen Sender payload with the stable idempotency key",async()=>{
    const request=vi.fn(async()=>Response.json({success:true,message:"Email queued",emailId:providerId}));
    expect(await dispatchSenderEmail(token,message,"swatchwell-test-fixture",request)).toBe(providerId);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("https://api.sender.net/v2/message/send",expect.objectContaining({
      method:"POST",redirect:"error",body:message,
      headers:expect.objectContaining({Authorization:"Bearer "+token,"Content-Type":"application/json","Accept":"application/json","Idempotency-Key":"swatchwell-test-fixture"})
    }));
  });
  it("accepts short opaque Sender email ids without changing the saved body",async()=>{
    const request=vi.fn(async()=>Response.json({success:true,emailId:"x"}));
    expect(await dispatchSenderEmail(token,message,"short-id-fixture",request)).toBe("x");
  });
  it("builds a fixed authenticated sender with exactly one recipient",()=>{
    const value=JSON.parse(message);
    expect(value.from).toEqual({email:"noreply@swatchwell.app",name:"Swatchwell"});
    expect(value.to).toEqual({email:recipient});
    expect(validSenderBody(message,recipient)).toBe(true);
    expect(validSenderBody(message,"another@example.invalid")).toBe(false);
  });
  it("supports HTML confirmation messages with the same validated Sender envelope",()=>{
    const html=createSenderBody({to:recipient,subject:"Confirm",html:"<p>Confirm</p>"});
    expect(validSenderBody(html,recipient)).toBe(true);
    expect(JSON.parse(html)).toEqual({from:{email:"noreply@swatchwell.app",name:"Swatchwell"},to:{email:recipient},subject:"Confirm",html:"<p>Confirm</p>"});
  });
  it("rejects malformed and extra-field message bodies before network access",async()=>{
    const request=vi.fn();
    expect(validSenderBody(JSON.stringify({...JSON.parse(message),to:{email:"other@example.invalid"}}),recipient)).toBe(false);
    const bad=[
      "not json",
      JSON.stringify({...JSON.parse(message),bcc:[recipient]}),
      JSON.stringify({...JSON.parse(message),from:{email:"other@example.invalid",name:"Swatchwell"}}),
      JSON.stringify({...JSON.parse(message),subject:"invalid\nsubject"})
    ];
    for(const body of bad)expect(await dispatchSenderEmail(token,body,"stable-key",request)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it("rejects malformed recipient whitespace and control characters",()=>{
    for(const recipient of ["bad address@example.invalid","bad\n@example.invalid","@example.invalid","missing-domain"]){
      expect(()=>createSenderBody({to:recipient,subject:"Fixture",text:"body"})).toThrow("sender_message_invalid");
    }
    for(const subject of ["bad\nsubject","bad\tsubject"]){
      expect(validSenderBody(JSON.stringify({...JSON.parse(message),subject}))).toBe(false);
    }
  });
  it("fails closed when the key, body or idempotency key is absent or invalid",async()=>{
    const request=vi.fn();
    expect(await dispatchSenderEmail(" ",message,"key",request)).toBeNull();
    expect(await dispatchSenderEmail(token,message,"",request)).toBeNull();
    expect(await dispatchSenderEmail(token,message,"x".repeat(256),request)).toBeNull();
    expect(await dispatchSenderEmail(token,"{}", "key",request)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it("does not claim acceptance for HTTP errors, malformed replies, or non-success results",async()=>{
    const responses=[
      ()=>new Response(null,{status:429}),
      ()=>Response.json({id:providerId}),
      ()=>Response.json({success:false,emailId:providerId}),
      ()=>Response.json({success:true,emailId:"bad id"}),
      ()=>new Response("not json",{status:200})
    ];
    for(const response of responses)expect(await dispatchSenderEmail(token,message,"stable-key",vi.fn(async()=>response()))).toBeNull();
  });
  it("keeps timeout and network outcomes uncertain without logging message details",async()=>{
    const request=vi.fn(async()=>{throw Error("offline");});
    expect(await dispatchSenderEmail(token,message,"stable-key",request)).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
