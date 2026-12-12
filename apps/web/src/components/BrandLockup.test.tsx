import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BrandLockup } from "./BrandLockup";
import { marketingText } from "../features/marketing/marketing-copy";
import type { Language } from "../lib/i18n";

describe("localised brand lockup", () => {
  it.each([
    ["en", "Tomorrow's outfit starts today."],
    ["nl", "De outfit van morgen begint vandaag."],
    ["fr", "La tenue de demain commence aujourd’hui."],
    ["de", "Das Outfit von morgen beginnt heute."],
  ] as const)("renders %s with the original PNG and only the active language", (language, slogan) => {
    const html = renderToStaticMarkup(<BrandLockup language={language}/>);
    const escape = (value: string) => value.replaceAll("'", "&#x27;");
    expect(html).toContain('src="/logo.png"');
    expect(html).toContain('alt="Swatchwell — ' + escape(slogan) + '"');
    expect(html).toContain('lang="' + language + '">');
    expect(html).toContain(escape(slogan));
    expect(html).not.toContain("/logo-full.svg");
    for (const other of ["en", "nl", "fr", "de"] as Language[]) {
      if (other !== language) expect(html).not.toContain(escape(marketingText(other,"brandTagline")));
    }
  });
  it("preserves the compact option for small mobile headers", () => {
    expect(renderToStaticMarkup(<BrandLockup language="fr" compactOnMobile/>)).toContain("brand-lockup--compact-mobile");
  });
});
