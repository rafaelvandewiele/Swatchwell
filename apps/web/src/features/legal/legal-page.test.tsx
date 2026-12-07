import { describe,it,expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import { ROUTES, isPublicPage, pageFromPath, safeReturnPath } from "../../lib/routes";
import LegalPage from "./LegalPage";
import { LEGAL_LINKS, getLegalDocument, legalKindForPage } from "./legal-copy";
import { legalReady, LEGAL_DETAILS, operatorFields, legalFieldLabel } from "./operator-details";

describe("legal policy drafts",()=>{
  it("provides all six distinct policies and maps them to public routes",()=>{
    expect(LEGAL_LINKS).toHaveLength(6);
    expect(new Set(LEGAL_LINKS.map(link=>link.href)).size).toBe(6);
    for(const link of LEGAL_LINKS){
      expect(ROUTES[link.page]).toBe(link.href);
      expect(isPublicPage(pageFromPath(link.href))).toBe(true);
      expect(legalKindForPage(link.page)).toBe(link.kind);
      expect(safeReturnPath(link.href)).toBe("/dashboard");
    }
  });
  it("provides substantial translated sections with unique anchors in all four languages",()=>{
    for(const link of LEGAL_LINKS){
      const ids=getLegalDocument(link.kind,"en").sections.map(section=>section.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThanOrEqual(3);
      for(const language of ["en","nl","fr","de"] as const){
        const doc=getLegalDocument(link.kind,language);
        expect(doc.title.length).toBeGreaterThan(8);
        expect(doc.intro.length).toBeGreaterThan(25);
        expect(doc.sections.map(section=>section.id)).toEqual(ids);
        for(const section of doc.sections){expect(section.title.length).toBeGreaterThan(3);expect(section.body.length).toBeGreaterThan(75);}
        for(const key of operatorFields)expect(legalFieldLabel(key,language)).toBeTruthy();
      }
    }
  });
  it("keeps all drafts explicitly incomplete and never fabricates operator data",()=>{
    expect(legalReady()).toBe(false);
    for(const key of ["name","address","email"] as const)expect(LEGAL_DETAILS[key].trim()).not.toBe("");
    expect(LEGAL_DETAILS.legalForm).toBe("");
    expect(LEGAL_DETAILS.vatNumber).toBe("");
    expect(LEGAL_DETAILS.enterpriseNumber).toBe("");
    for(const link of LEGAL_LINKS){
      const html=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(LegalPage,{kind:link.kind})}));
      expect(html).toContain("Draft");
      expect(html).toContain("To be completed by operator");
      expect(html).toContain('id="operator-details"');
      expect(html).toContain('href="#operator-details"');
      expect(html).not.toContain('mailto:');
    }
  });
  it("distinguishes withdrawal and cancellation without falsely claiming a live online function",()=>{
    const page=getLegalDocument("subscription","en");
    expect(page.sections.find(section=>section.id==="withdraw")?.body).toContain("14 calendar days");
    expect(page.sections.find(section=>section.id==="exercise")?.body).toContain("must be implemented");
    expect(page.sections.find(section=>section.id==="form")?.body).toContain("Signature");
  });
});
