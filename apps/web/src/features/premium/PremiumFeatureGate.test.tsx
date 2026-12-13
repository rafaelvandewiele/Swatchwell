import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import PremiumFeatureGate from "./PremiumFeatureGate";
import { PREMIUM_FEATURES, type PremiumAccess, type PremiumFeature } from "./premium-access";

const noop = () => {};
function render(feature: PremiumFeature, access: PremiumAccess, accountId: string | null = access === "signedout" ? null : "account") {
  return renderToStaticMarkup(createElement(I18nProvider,{children:
    createElement(PremiumFeatureGate,{feature,access,accountId,onSignIn:noop,onRetry:noop,children:createElement("div",null,"Private premium workspace")})
  }));
}
describe("Premium page consistency", () => {
  for (const feature of Object.keys(PREMIUM_FEATURES) as PremiumFeature[]) {
    it("renders the shared signed-out and free-account gate for " + feature, () => {
      for (const access of ["signedout","locked"] as const) {
        const html = render(feature,access);
        expect(html).toContain('class="page-content premium-feature-page"');
        expect(html).toContain('class="premium-feature-card"');
        expect(html).toContain("Swatchwell Premium");
        expect(html).not.toContain("€2.99 per month");
        expect(html).toContain("New Premium subscriptions are temporarily unavailable.");
        expect(html).toContain("Existing Premium members");
        expect(html).toContain(feature);
        expect(html).toContain(access === "signedout" ? "Sign in" : 'href="/wardrobe"');
        expect(html).not.toContain("Subscribe to Premium");
        expect(html).not.toContain("Private premium workspace");
      }
      expect(render(feature,"allowed")).toContain("Private premium workspace");
      expect(render(feature,"allowed")).not.toContain("premium-feature-card");
    });
  }
  it("does not show an upgrade CTA when access is still being checked or could not be verified", () => {
    for (const access of ["checking","error"] as const) {
      const html = render("Weekly planner",access);
      expect(html).not.toContain("Subscribe to Premium");
      expect(html).not.toContain("Private premium workspace");
      expect(html).toContain(access === "checking" ? "Checking your Premium access..." : "Retry access check");
    }
    expect(render("Weekly planner","allowed",null)).not.toContain("Private premium workspace");
  });
});
