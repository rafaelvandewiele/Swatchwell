import { describe, expect, it } from "vitest";
import { productLinkRelation, selectStructuredProduct, productSourceUrl } from "./product-evidence";

type Item = { url?: string; variants?: Item[]; name: string };
const red: Item = {url:"/shirt?color=red",name:"red"};
const blue: Item = {url:"/shirt?color=blue",name:"blue"};
const group: Item = {url:"/shirt",name:"group",variants:[red,blue]};
const related: Item = {url:"/jacket",name:"unrelated"};
function select(direct: Item[], groups: Item[], url: string) {
  const page = new URL("https://example.com"+url);
  return selectStructuredProduct(direct, groups, item => item.variants ?? [], item => productLinkRelation([item.url],page));
}

describe("product identity and shareable links", () => {
  it("recognises exact canonical aliases and preserves colour selection", () => {
    const page = new URL("https://www.example.com/shirt?color=blue&utm_source=test");
    expect(productLinkRelation(["https://example.com/shirt/?color=blue&fbclid=1"],page)).toBe("exact");
    expect(productLinkRelation(["/shirt?color=blue&srsltid=abc&gad_source=1&gad_campaignid=42&gbraid=xyz"],page)).toBe("exact");
    expect(productLinkRelation(["/shirt?color=blue&gad_colour=red"],page)).toBe("path");
    expect(productLinkRelation(["/shirt?color=red"],page)).toBe("path");
    expect(productLinkRelation(["/shirt"],page)).toBe("path");
    expect(productLinkRelation(["https://example.com.evil.example/shirt?color=blue"],page)).toBe("unrelated");
    expect(productLinkRelation(["https://user@example.com/shirt?color=blue"],page)).toBe("unrelated");
    expect(productLinkRelation(["https://example.com:444/shirt?color=blue"],page)).toBe("unrelated");
    expect(productLinkRelation(["/shirt?color=blue#red"],page)).toBe("path");
    expect(productLinkRelation([undefined,"#product"],page)).toBe("unknown");
  });
  it("prefers an exact variant over an unrelated Product", () => {
    expect(select([related],[group],"/shirt?color=blue")).toMatchObject({product:blue,group,matchedVariant:true,ambiguous:false});
  });
  it("keeps an unresolved or conflicting group ambiguous", () => {
    expect(select([],[group],"/shirt?color=green")).toMatchObject({product:group,ambiguous:true});
    const duplicated: Item = {...group,variants:[blue,{...blue,name:"duplicate"}]};
    expect(select([],[duplicated],"/shirt?color=blue")).toMatchObject({product:duplicated,ambiguous:true});
  });
  it("rejects unrelated products and does not inherit their brand", () => {
    expect(select([related],[],"/shirt").product).toBeUndefined();
    expect(select([{name:"one"},{name:"two"}],[],"/shirt").product).toBeUndefined();
    expect(select([{url:"/shirt",name:"shirt"}],[{url:"/jacket",name:"other group"}],"/shirt").group).toBeUndefined();
  });
  it("strips tracking, authentication and arbitrary query parameters", () => {
    expect(productSourceUrl("https://www.example.com/shirt?variant=42&dwvar_A1_color=BLUE&utm_source=x&token=private#item")).toBe("https://www.example.com/shirt?variant=42&dwvar_A1_color=BLUE");
    expect(productSourceUrl("https://user:pass@example.com/shirt")).toBeNull();
    expect(productSourceUrl("http://example.com/shirt")).toBeNull();
    expect(productSourceUrl("javascript:alert(1)")).toBeNull();
  });
});
