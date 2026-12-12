import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SwatchSelect } from "./SwatchSelect";
import { moveSelectIndex, searchSelectIndex } from "./select-options";

describe("Swatchwell select",()=>{
  it("renders a controlled, accessible, non-native menu trigger",()=>{
    const html=renderToStaticMarkup(<SwatchSelect value="sweater" aria-label="Category" onValueChange={()=>{}}><option value="shirt">Shirts</option><option value="sweater">Sweaters</option></SwatchSelect>);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-label="Category"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('type="button"');
    expect(html).toContain('Sweaters');
    expect(html).not.toContain("<select");
    expect(html).not.toContain("<option");
  });
  it("preserves numeric choices, combined labels and disabled state",()=>{
    const html=renderToStaticMarkup(<SwatchSelect value={7} disabled onValueChange={()=>{}}><option value={7}>7 days</option></SwatchSelect>);
    expect(html).toContain("7 days");
    expect(html).toContain("disabled");
    expect(renderToStaticMarkup(<SwatchSelect value="x" onValueChange={()=>{}}><option value="x">Saved {"· "}Profile</option></SwatchSelect>)).toContain("Saved · Profile");
  });
  it("skips disabled entries and handles Home, End and typeahead",()=>{
    const options=[{value:"a",label:"Été",disabled:false},{value:"b",label:"Empty",disabled:true},{value:"c",label:"Evening",disabled:false}];
    expect(moveSelectIndex(options,0,1)).toBe(2);
    expect(moveSelectIndex(options,2,-1)).toBe(0);
    expect(moveSelectIndex(options,-1,1)).toBe(0);
    expect(moveSelectIndex(options,options.length,-1)).toBe(2);
    expect(searchSelectIndex(options,"ete",2)).toBe(0);
    expect(searchSelectIndex(options,"e",0)).toBe(2);
    expect(searchSelectIndex(options,"ee",0)).toBe(2);
    expect(searchSelectIndex(options,"empty",0)).toBe(-1);
  });
});
