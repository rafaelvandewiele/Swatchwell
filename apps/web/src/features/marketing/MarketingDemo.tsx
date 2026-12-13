import { useState } from "react";
import { StudioSwatches } from "../color-combinations/StudioSwatches";
import { STUDIO_LABELS } from "../color-combinations/studio-model";
import { authHref } from "../../lib/routes";
import { Icon } from "../../components/Icon";
import { LayeredOutfitIllustration, useGarmentVectors } from "../../components/OutfitIllustration";
import { useI18n } from "../../lib/i18n";
import { marketingText } from "./marketing-copy";
import {NEW_SUBSCRIPTIONS_AVAILABLE} from "../premium/new-subscription-availability";
import { changeDemoColour, DEMO_GARMENTS, demoOptions, demoPresets, initialDemoCombination } from "./marketing-demo";

export default function MarketingDemo({ interactive = true, signedIn = false }: { interactive?: boolean; signedIn?: boolean }) {
  const { t, language } = useI18n();
  const [combination, setCombination] = useState(initialDemoCombination);
  const { vectors, illustrationsLoading } = useGarmentVectors();
  return <figure className={`site-preview site-live-demo ${interactive ? "" : "site-demo-static"}`}>
    <div className="site-preview-top">
      <span className="site-demo-brand">SWATCHWELL<span>.</span></span>
      <span className="site-preview-tag">{marketingText(language, "preview")}</span>
      {interactive && <span className="site-demo-live">{marketingText(language, "demoLive")}</span>}
    </div>
    <div className="site-demo-intro">
      <span className="site-kicker">{marketingText(language, "demoKicker")}</span>
      <h2>{marketingText(language, "demoTitle")}</h2>
      {interactive && <p>{marketingText(language, "demoBody")}</p>}
    </div>
    {interactive && <div className="site-demo-presets" role="group" aria-label={marketingText(language, "presetTitle")}>
      {demoPresets().map(({label, combination: preset}) => <button key={preset.id} type="button" aria-pressed={combination.id === preset.id} onClick={() => setCombination(preset)}>
        <span className="site-demo-preset-palette" aria-hidden="true">{DEMO_GARMENTS.map(garment => <i key={garment} style={{ backgroundColor: preset[garment].hex }}/>)}</span>
        {marketingText(language, label)}
      </button>)}
    </div>}
    <div className="site-demo-grid">
      <div className="site-demo-stage">
        <span className="site-demo-stage-label">{t("OUTFIT PREVIEW")}</span>
        <LayeredOutfitIllustration colours={combination} vectors={vectors} loading={illustrationsLoading} />
        <div className="site-demo-palette" aria-hidden="true">{DEMO_GARMENTS.map(garment => <span key={garment} style={{ backgroundColor: combination[garment].hex }}/>)}</div>
      </div>
      {interactive && <div className="site-demo-controls">
        {DEMO_GARMENTS.map(garment => <StudioSwatches key={garment} label={t(STUDIO_LABELS[garment])} selected={combination[garment]} options={demoOptions(combination, garment)} onSelect={hex=>setCombination(current=>changeDemoColour(current,garment,hex))}/>)}
        <p className="site-demo-adjust">{marketingText(language, "demoAdjust")}</p>
        <button type="button" className="site-demo-reset" onClick={() => setCombination(initialDemoCombination())}>{marketingText(language, "demoReset")}</button>
      </div>}
    </div>
    <figcaption className="site-demo-caption">
      <div><span className="site-demo-check" aria-hidden="true">✓</span><strong>{marketingText(language, "demoGuide")}</strong></div>
      <p className="site-sr-only" aria-live="polite" aria-atomic="true">{DEMO_GARMENTS.map(garment => t(combination[garment].name)).join(" · ")}</p>
      {interactive && <div className="site-demo-upgrade"><p>{marketingText(language,"demoLimited")}</p><a className="site-button" href={NEW_SUBSCRIPTIONS_AVAILABLE?(signedIn?"/colour-combinations":authHref("Create account","/colour-combinations")):(signedIn?"/dashboard":"/register")}>{marketingText(language,NEW_SUBSCRIPTIONS_AVAILABLE?(signedIn?"demoOpen":"demoUnlock"):(signedIn?"openDashboard":"startFree"))} <Icon name="arrow-right"/></a></div>}
    </figcaption>
  </figure>;
}
