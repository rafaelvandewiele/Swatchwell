import test from "node:test";
import assert from "node:assert/strict";
import { parseShopifyProduct } from "../supabase/functions/import-wardrobe-product/product.ts";

const page = new URL("https://colorfulstandard.com/products/oxford-shirt");
const good = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/navy-packshot-front.jpg?v=1796560000";
const bad = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/other-colour-model.jpg?v=1796560000";
const fixture = {
  id: 123, handle: "oxford-shirt", title: "Oxford Shirt", type: "Shirt", vendor: "Example",
  options: [{ name: "Colour", position: 1, values: ["Navy"] }, { name: "Size", position: 2, values: ["M"] }],
  variants: [{ id: 101, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: good } }],
  featured_image: good,
  images: [{ src: good, variant_ids: [101] }, { src: bad, variant_ids: [999] }],
};

test("single-colour gallery rejects images associated with an unknown variant", () => {
  assert.deepEqual(parseShopifyProduct(fixture, page)?.imageUrls, [good]);
});
