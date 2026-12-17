import { describe,it,expect,vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import { ROUTES, isPublicPage, pageFromPath, safeReturnPath } from "../../lib/routes";
import LegalPage from "./LegalPage";
import { LEGAL_LINKS, getLegalDocument, legalKindForPage } from "./legal-copy";
import { legalPoliciesPublished, legalReady, LEGAL_DETAILS, operatorFields, legalFieldLabel, readLegalDetails, visibleLegalFields, LEGAL_TEXT_REVISION } from "./operator-details";

describe("legal policy publication",()=>{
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
  it("keeps drafts non-effective, omits missing identifiers and reads operator details from an explicit configuration",()=>{
    expect(legalReady()).toBe(false);
    const fixture=readLegalDetails({
      VITE_LEGAL_OPERATOR_NAME:"Example Operator",
      VITE_LEGAL_OPERATOR_ADDRESS:"Example business address, Belgium",
      VITE_LEGAL_CONTACT_EMAIL:"support@example.test",
      VITE_LEGAL_ENTERPRISE_NUMBER:"",
      VITE_LEGAL_VAT_NUMBER:"",
    });
    expect(fixture.name).toBe("Example Operator");
    expect(fixture.address).toBe("Example business address, Belgium");
    expect(fixture.email).toBe("support@example.test");
    expect(visibleLegalFields(operatorFields,fixture)).toEqual(["name","address","email"]);
    expect(visibleLegalFields(operatorFields,{...fixture,enterpriseNumber:"TEST-ID",vatNumber:"TEST-VAT"})).toContain("enterpriseNumber");
    expect(readLegalDetails({VITE_LEGAL_CONTACT_EMAIL:"javascript:alert(1)"}).email).toBe("");
    expect(readLegalDetails({}).address).toBe("");
    expect(readLegalDetails({}).name).toBe("");
    expect(readLegalDetails({}).vatNumber).toBe("");
    expect(readLegalDetails({}).enterpriseNumber).toBe("");
    for(const link of LEGAL_LINKS){
      const html=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(LegalPage,{kind:link.kind})}));
      if (legalPoliciesPublished()) {
        expect(html).not.toContain("Draft");
        expect(html.toLowerCase()).toContain(`datetime="${LEGAL_DETAILS.effectiveDate}"`);
      } else {
        expect(html).toContain("Draft");
      }
      expect(html).toContain(LEGAL_TEXT_REVISION);
      expect(html).toContain('id="operator-details"');
      expect(html).toContain('href="#operator-details"');
      if(LEGAL_DETAILS.email)expect(html).toContain('mailto:'+LEGAL_DETAILS.email);
      if(!LEGAL_DETAILS.enterpriseNumber)expect(html).not.toContain("Belgian enterprise number");
      if(!LEGAL_DETAILS.vatNumber)expect(html).not.toContain("VAT identification or confirmed non-applicability");
    }
  });
  it("publishes approved texts on their configured date even when registration IDs are omitted",()=>{
    const fixture=readLegalDetails({
      VITE_LEGAL_OPERATOR_NAME:"Example Operator",
      VITE_LEGAL_OPERATOR_ADDRESS:"Example business address, Belgium",
      VITE_LEGAL_CONTACT_EMAIL:"support@example.test",
      VITE_LEGAL_EFFECTIVE_DATE:"2026-12-17",
    });
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-16T22:59:59Z"));
      expect(legalPoliciesPublished(fixture)).toBe(false);
      vi.setSystemTime(new Date("2026-12-16T23:00:00Z"));
      expect(legalPoliciesPublished(fixture)).toBe(true);
      expect(legalReady()).toBe(false);
      expect(legalPoliciesPublished({...fixture,effectiveDate:"2026-02-30"})).toBe(false);
      expect(legalPoliciesPublished({...fixture,effectiveDate:""})).toBe(false);
      expect(legalPoliciesPublished({...fixture,address:""})).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it("distinguishes withdrawal and cancellation without falsely claiming a live online function",()=>{
    const page=getLegalDocument("subscription","en");
    expect(page.sections.find(section=>section.id==="withdraw")?.body).toContain("14 calendar days");
    expect(page.sections.find(section=>section.id==="exercise")?.body).toContain("a missing online function does not remove your withdrawal rights");
    expect(page.sections.find(section=>section.id==="form")?.body).toContain("Signature");
    expect(page.sections.find(section=>section.id==="refund")?.body).toContain("no later than 14 days");
  });
});
