import {describe,it,expect} from "vitest";
import {readBoundedText} from "./billing-request";
describe("bounded billing request",()=>{
  const make=(body:string,headers?:HeadersInit)=>new Request("https://example.test/",{method:"POST",body,headers});
  it("counts UTF-8 bytes and preserves exact webhook text",async()=>{
    expect(await readBoundedText(make('{"name":"é"}'),32)).toBe('{"name":"é"}');
    expect(await readBoundedText(make("é"),2)).toBe("é");
    await expect(readBoundedText(make("é"),1)).rejects.toThrow("body_too_large");
    expect(await readBoundedText(new Request("https://example.test/"),10)).toBe("");
  });
  it("rejects declared or actual oversized bodies and malformed UTF-8",async()=>{
    await expect(readBoundedText(make("x",{"content-length":"100"}),2)).rejects.toThrow("body_too_large");
    await expect(readBoundedText(make("xxx",{"content-length":"1"}),2)).rejects.toThrow("body_too_large");
    await expect(readBoundedText(new Request("https://example.test/",{method:"POST",body:new Uint8Array([0xc3,0x28])}),8)).rejects.toThrow();
  });
});
