import type { Language } from "../lib/i18n";
import { marketingText } from "../features/marketing/marketing-copy";
import "./BrandLockup.css";

/**
 * Reuse the original transparent 1800 × 550 brand PNG in every locale.
 * The lightweight SVG text layer uses the same alignment as the original
 * full lockup. No language-specific raster, font download or network lookup.
 */
export function BrandLockup({language, className = "", compactOnMobile = false}: {
  language: Language; className?: string; compactOnMobile?: boolean;
}) {
  const tagline = marketingText(language, "brandTagline");
  return <span className={("brand-lockup " + (compactOnMobile ? "brand-lockup--compact-mobile " : "") + className).trim()}>
    <img src="/logo.png" width={1800} height={550} alt={"Swatchwell — " + tagline}/>
    <svg className="brand-lockup-slogan" viewBox="0 0 1800 570" aria-hidden="true" focusable="false">
      <text x="466.5" y="516" textLength="1250" lengthAdjust="spacingAndGlyphs" lang={language}>{tagline}</text>
    </svg>
  </span>;
}
