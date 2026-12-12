import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SwatchSearch } from "./SwatchSearch";

describe("Swatchwell search",()=>{
  it("uses a real named, controlled search field and a decorative vector icon",()=>{
    const html=renderToStaticMarkup(<SwatchSearch value="" onValueChange={()=>{}} label="Search wardrobe" clearLabel="Clear search" placeholder="Search..." className="wardrobe-search"/>);
    expect(html).toContain('class="swatch-search wardrobe-search"');
    expect(html).toContain('type="search"');
    expect(html).toContain('aria-label="Search wardrobe"');
    expect(html).toContain('placeholder="Search..."');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('swatch-search-icon');
    expect(html).not.toContain('swatch-search-clear');
  });
  it("exposes a localised non-submit clear action only for a nonempty value",()=>{
    const html=renderToStaticMarkup(<SwatchSearch value="marine" onValueChange={()=>{}} label="Zoeken" clearLabel="Zoekopdracht wissen"/>);
    expect(html).toContain('value="marine"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Zoekopdracht wissen"');
    expect(html).toContain('swatch-search-clear');
  });
  it("preserves disabled states and escapes user input",()=>{
    const html=renderToStaticMarkup(<SwatchSearch disabled value={'<script>alert(1)</script>'} onValueChange={()=>{}} label="Search" clearLabel="Clear"/>);
    expect(html).toContain('data-disabled="true"');
    expect(html.match(/ disabled=""/g)).toHaveLength(2);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
