import { describe,expect,it } from "vitest";
import { recolourShirtInset } from "./garment-tint";
const path='m582 1476-157-0.023c15-16 26-31 35-50 31-66 41-144 50-216l19 123c10 49 23 103 53 144';
describe("layered blazer shirt inset",()=>{
  it("recolours only the exact lower opening and leaves outlines and other fabric alone",()=>{
    const svg='<path d="M1 1" fill="#263B55"/><path d="'+path+'" fill="#263B55"/><path d="M2 2"/>';
    expect(recolourShirtInset(svg,"#F1EDE3")).toBe('<path d="M1 1" fill="#263B55"/><path d="'+path+'" fill="#F1EDE3"/><path d="M2 2"/>');
    expect(recolourShirtInset(svg,'bad')).toBe(svg);
  });
});
