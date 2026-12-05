import { describe, expect, it } from "vitest";
import { toGeneratorItem } from "./wardrobe-adapter";
describe("wardrobe patterns", () => {
  it("retains a pattern when converting a wardrobe garment", () => {
    expect(toGeneratorItem({ id: "a", name: "Oxford", category: "Shirts", color: "#FFFFFF", pattern: "striped" }).pattern).toBe("striped");
  });
  it("does not label older wardrobe records as solid without evidence", () => {
    expect(toGeneratorItem({ id: "a", name: "Oxford", category: "Shirts", color: "#FFFFFF" }).pattern).toBeUndefined();
  });
});
