import test from "node:test";
import assert from "node:assert/strict";
import { parseShopifyProduct, shopifyProductEndpoint } from "../supabase/functions/import-wardrobe-product/product.ts";
import { productLinkRelation, productSourceUrl } from "../supabase/functions/import-wardrobe-product/product-evidence.ts";
import { normalizeProductSourceUrl, normalizePrivateImportRequestUrl } from "../packages/shared/src/product-source.ts";

const page = new URL("https://colorfulstandard.com/products/oxford-shirt");
const red = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/red-packshot-front.jpg?v=1796560000";
const blue = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/blue-packshot-front.jpg?v=1796560000";
const product = (variants = [
  { id: 101, sku: "RED-S", options: ["Red", "S"], featured_image: { src: red } },
  { id: 102, sku: "BLUE-M", options: ["Blue", "M"], featured_image: { src: blue } },
], images = [red, blue]) => ({
  id: 123, handle: "oxford-shirt", title: "Oxford Shirt", type: "Shirt", vendor: "Example",
  options: [{ name: "Colour", position: 1, values: ["Red", "Blue"] }, { name: "Size", position: 2, values: ["S", "M"] }],
  variants, featured_image: red, images,
});

test("option_values IDs remain unresolved and do not fall back to a gallery", () => {
  for (const query of ["?option_values=501,702", "?variant=102&option_values=501,702", "?option_values=501&option_values=702", "?%6Fption_values=501,702"]) {
    const result = parseShopifyProduct(product(), new URL(page.href + query));
    assert.deepEqual(result?.colors, []);
    assert.deepEqual(result?.imageUrls, []);
  }
});

test("duplicate SKU selector remains unresolved", () => {
  const duplicateSku = product([
    { id: 101, sku: "SHARED", options: ["Blue", "S"], featured_image: { src: blue } },
    { id: 102, sku: "SHARED", options: ["Blue", "M"], featured_image: { src: blue } },
  ], [blue]);
  const result = parseShopifyProduct(duplicateSku, new URL(page.href + "?sku=shared"));
  assert.deepEqual(result?.colors, []);
  assert.deepEqual(result?.imageUrls, []);
});

test("a 250-variant response does not imply a complete default palette or unique SKU", () => {
  const capped = Array.from({ length: 250 }, (_, index) => ({
    id: index + 1, sku: "SKU-" + (index + 1), options: ["Blue", "M"], featured_image: null,
  }));
  const bare = parseShopifyProduct(product(capped, [red, blue]), page);
  assert.deepEqual(bare?.colors, []);
  assert.deepEqual(bare?.imageUrls, []);
  const sku = parseShopifyProduct(product(capped, [red, blue]), new URL(page.href + "?sku=SKU-1"));
  assert.deepEqual(sku?.colors, []);
  assert.deepEqual(sku?.imageUrls, []);
});

test("a selected variant beyond the 250-row response remains unresolved", () => {
  const truncated = Array.from({ length: 251 }, (_, index) => ({
    id: index + 1, sku: "SKU-" + (index + 1), options: ["Blue", "M"], featured_image: index === 249 ? { src: blue } : null,
  }));
  const visible = parseShopifyProduct(product(truncated, [blue]), new URL(page.href + "?variant=250"));
  assert.deepEqual(visible?.colors, ["#416A9B"]);
  assert.deepEqual(visible?.imageUrls, [blue]);
  const beyond = parseShopifyProduct(product(truncated, [blue]), new URL(page.href + "?variant=251"));
  assert.deepEqual(beyond?.colors, []);
  assert.deepEqual(beyond?.imageUrls, []);
});

test("a visibly unambiguous gallery rejects explicit unknown variant associations", () => {
  const navy = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/navy-packshot-front.jpg?v=1796560000";
  const other = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/other-colour-model.jpg?v=1796560000";
  const singleColour = product([
    { id: 101, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: navy } },
  ], [{ src: navy, variant_ids: [101] }, { src: other, variant_ids: [999] }]);
  singleColour.options[0].values = ["Navy"];
  singleColour.featured_image = navy;
  const result = parseShopifyProduct(singleColour, page);
  assert.deepEqual(result?.imageUrls, [navy]);
  const sameColourOtherSize = product([
    { id: 101, sku: "NAVY-S", options: ["Navy", "S"], featured_image: { src: other } },
    { id: 102, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: navy } },
  ], [{ src: other, variant_ids: [101] }, { src: navy, variant_ids: [102] }]);
  sameColourOtherSize.options[0].values = ["Navy"];
  sameColourOtherSize.featured_image = navy;
  assert.deepEqual(parseShopifyProduct(sameColourOtherSize, new URL(page.href + "?variant=102"))?.imageUrls, [navy]);
});

test("conflicting selectors, duplicate variant IDs and incomplete colour evidence fail closed", () => {
  const conflict = parseShopifyProduct(product(), new URL(page.href + "?variant=102&sku=RED-S"));
  assert.deepEqual(conflict?.colors, []);
  assert.deepEqual(conflict?.imageUrls, []);
  const duplicateId = product([
    { id: 101, sku: "RED-S", options: ["Red", "S"], featured_image: { src: red } },
    { id: 101, sku: "BLUE-M", options: ["Blue", "M"], featured_image: { src: blue } },
  ]);
  assert.deepEqual(parseShopifyProduct(duplicateId, new URL(page.href + "?variant=101"))?.imageUrls, []);
  const duplicateBareId = product([
    { id: 101, sku: "NAVY-S", options: ["Navy", "S"], featured_image: { src: blue } },
    { id: 101, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: blue } },
  ], [blue]);
  assert.deepEqual(parseShopifyProduct(duplicateBareId, page)?.colors, []);
  assert.deepEqual(parseShopifyProduct(duplicateBareId, page)?.imageUrls, []);
  const missingColour = product([{ id: 201, sku: "UNKNOWN", options: ["", "M"], featured_image: { src: blue } }], [blue]);
  assert.deepEqual(parseShopifyProduct(missingColour, page)?.colors, []);
  assert.deepEqual(parseShopifyProduct(missingColour, page)?.imageUrls, []);
});

test("249 variants may support a complete single-colour default; the 250 cap cannot", () => {
  const rows = Array.from({ length: 249 }, (_, index) => ({
    id: index + 1, sku: "NAVY-" + (index + 1), options: ["Navy", "M"], featured_image: null,
  }));
  const beforeCap = product(rows, [blue]);
  beforeCap.options[0].values = ["Navy"];
  assert.deepEqual(parseShopifyProduct(beforeCap, page)?.colors, ["#172D50"]);
  const atCap = product([...rows, { id: 250, sku: "NAVY-250", options: ["Navy", "M"], featured_image: { src: blue } }], [blue]);
  atCap.options[0].values = ["Navy"];
  assert.deepEqual(parseShopifyProduct(atCap, page)?.colors, []);
  const exactAtCap = parseShopifyProduct(atCap, new URL(page.href + "?variant=250&sku=NAVY-250"));
  assert.deepEqual(exactAtCap?.colors, ["#172D50"]);
  assert.deepEqual(exactAtCap?.imageUrls, [blue]);
});

test("numeric Shopify IDs outside the safe integer range cannot be selected as numbers", () => {
  const unsafe = product([
    { id: 9007199254740993, sku: "UNSAFE", options: ["Blue", "M"], featured_image: { src: blue } },
  ], [blue]);
  const unsafeResult = parseShopifyProduct(unsafe, new URL(page.href + "?variant=9007199254740993"));
  assert.deepEqual(unsafeResult?.colors, []);
  assert.deepEqual(unsafeResult?.imageUrls, []);
  const exactDecimal = product([
    { id: "9007199254740993", sku: "EXACT", options: ["Blue", "M"], featured_image: { src: blue } },
  ], [blue]);
  const exactResult = parseShopifyProduct(exactDecimal, new URL(page.href + "?variant=9007199254740993"));
  assert.ok(exactResult?.colors.length);
  assert.ok(exactResult?.imageUrls.length);
});

test("option_values stays ordered with locale and collection identity and never selects a default", () => {
  const source = "https://colorfulstandard.com/en-be/collections/ss26/products/oxford-shirt?option_values=702%2C501";
  assert.equal(normalizeProductSourceUrl(source), source);
  assert.equal(normalizePrivateImportRequestUrl(source), source);
  const endpoint = shopifyProductEndpoint(new URL(source), "colorfulstandard");
  assert.equal(endpoint?.href, "https://colorfulstandard.com/en-be/products/oxford-shirt.js");
  const reversed = new URL("https://colorfulstandard.com/en-be/collections/ss26/products/oxford-shirt?option_values=501%2C702");
  assert.equal(productLinkRelation([reversed.href], new URL(source)), "path");
  assert.deepEqual(parseShopifyProduct(product(), new URL(source))?.colors, []);
  assert.deepEqual(parseShopifyProduct(product(), new URL(source))?.imageUrls, []);
});

test("client and Edge URL policies preserve Shopify locale, handle, variant, SKU and option order", () => {
  const source = "https://colorfulstandard.com/en-be/collections/ss26/products/oxford-shirt?variant=101&sku=NAVY-M&option_values=702%2C501";
  for (const normalize of [normalizeProductSourceUrl, normalizePrivateImportRequestUrl, productSourceUrl]) assert.equal(normalize(source), source);
  const reordered = source.replace("702%2C501", "501%2C702");
  assert.equal(productLinkRelation([reordered], new URL(source)), "path");
});

test("the shared adapter retains selector behavior across six configured Shopify stores", () => {
  const stores = [
    ["ami", "www.amiparis.com"], ["arte", "arte-antwerp.com"], ["bellerose", "bellerose.com"],
    ["colorfulstandard", "colorfulstandard.com"], ["danjohn", "danjohn.com"], ["noexcess", "no-excess.com"],
  ];
  for (const [retailer, host] of stores) {
    const url = new URL(`https://${host}/en-be/collections/fixture/products/oxford-shirt?variant=102`);
    assert.equal(shopifyProductEndpoint(url, retailer)?.pathname, "/en-be/products/oxford-shirt.js");
    assert.ok(parseShopifyProduct(product(), url)?.colors.length);
    assert.deepEqual(parseShopifyProduct(product(), url)?.imageUrls, [blue]);
  }
});

test("Dstrezzed does not infer a family photo from a possibly truncated default list", () => {
  const dstrezzedPage = new URL("https://www.dstrezzed.com/products/flannel-shirt-123456");
  const familyPhoto = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/123456_143_1_flatshot.jpg?v=1796560000";
  const variants = Array.from({ length: 250 }, (_, index) => ({
    id: index + 1, sku: "123456-" + (index + 1), options: ["Navy", "M"], featured_image: index === 249 ? { src: familyPhoto } : null,
  }));
  const truncated = {
    id: 456, handle: "flannel-shirt-123456", title: "Flannel Shirt", type: "Shirt", vendor: "Dstrezzed",
    options: [{ name: "Colour", position: 1, values: ["Navy"] }, { name: "Size", position: 2, values: ["M"] }],
    variants, featured_image: familyPhoto, images: [familyPhoto],
  };
  assert.deepEqual(parseShopifyProduct(truncated, dstrezzedPage)?.colors, []);
  assert.deepEqual(parseShopifyProduct(truncated, dstrezzedPage)?.imageUrls, []);
  const explicit = parseShopifyProduct(truncated, new URL(dstrezzedPage.href + "?variant=250"));
  assert.ok(explicit?.colors.length);
  assert.deepEqual(explicit?.imageUrls, [familyPhoto]);
});
