import {describe,it,expect} from "vitest";
import {validateWithdrawal,receiptText,withdrawalCopy} from "./withdrawal.mjs";
const input={id:"12d708f0-c353-4ec1-9af0-47f81c2f115e",name:" Léa D’Angelo ",contract:"INV-001 / 2026",email:"TEST@Example.com",language:"nl",confirmed:true};
describe("withdrawal intake",()=>{
  it("normalises single-recipient fields and preserves international names",()=>{
    expect(validateWithdrawal(input)).toMatchObject({name:"Léa D’Angelo",email:"test@example.com"});
  });
  it("requires explicit confirmation, a UUIDv4 and supported locale",()=>{
    for(const change of [{confirmed:false},{id:"bad"},{language:"xx"},{unexpected:true}])expect(validateWithdrawal({...input,...change})).toBeNull();
  });
  it("rejects markup, URLs, control characters, multiple recipients and oversized values",()=>{
    for(const change of [{name:"A\nBcc: spam"},{contract:"https://example.com"},{contract:"<script>"},{email:"a@example.com,b@example.com"},{name:"A".repeat(121)},{contract:"A".repeat(201)}])expect(validateWithdrawal({...input,...change})).toBeNull();
  });
  it("includes the declaration, identity, timestamp and reference in every acknowledgement language",()=>{
    for(const language of ["en","nl","fr","de"] as const){
      const payload=validateWithdrawal({...input,language})!;
      const text=receiptText(payload,"2026-12-05T12:00:00Z",withdrawalCopy);
      expect(text).toContain(withdrawalCopy[language].statement);
      expect(text).toContain(payload.name);expect(text).toContain(payload.contract);expect(text).toContain(payload.email);
      expect(text).toContain(payload.id);expect(text).toContain("2026-12-05T12:00:00.000Z");
    }
  });
});
