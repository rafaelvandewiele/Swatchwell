import { useState, type CSSProperties } from "react";
import { Icon } from "../../components/Icon";
import { LayeredOutfitIllustration, useGarmentVectors } from "../../components/OutfitIllustration";
import { useI18n } from "../../lib/i18n";
import { marketingText } from "./marketing-copy";
import { changeDemoColour, DEMO_GARMENTS, demoOptions, initialDemoCombination } from "./marketing-demo";

const labels = { upper: "Upper layer", shirt: "Shirt", trousers: "Trousers" } as const;

export default function MarketingDemo() {
  const { t, language } = useI18n();
  const [combination, setCombination] = useState(initialDemoCombination);
  const { vectors, illustrationsLoading } = useGarmentVectors();
  return <figure className="site-preview site-live-demo">
    <div className="site-preview-top">
      <span className="site-demo-brand">SWATCHWELL<span>.</span></span>
      <span className="site-preview-tag">{marketingText(language, "preview")}</span>
      <span className="site-demo-live">{marketingText(language, "demoLive")}</span>
    </div>
    <div className="site-demo-intro">
      <span className="site-kicker">{marketingText(language, "demoKicker")}</span>
      <h2>{marketingText(language, "demoTitle")}</h2>
      <p>{marketingText(language, "demoBody")}</p>
    </div>
    <div className="site-demo-grid">
      <div className="site-demo-stage">
        <span className="site-demo-stage-label">{t("OUTFIT PREVIEW")}</span>
        <LayeredOutfitIllustration colours={combination} vectors={vectors} loading={illustrationsLoading} />
        <div className="site-demo-palette" aria-hidden="true">{DEMO_GARMENTS.map(garment => <span key={garment} style={{ backgroundColor: combination[garment].hex }}/>)}</div>
      </div>
      <div className="site-demo-controls">
        {DEMO_GARMENTS.map((garment, index) => {
          const options = demoOptions(combination, garment);
          return <div key={garment} className="site-demo-choice">
            <label>
              <span className="site-demo-label"><span>0{index + 1}</span> {t(labels[garment])}</span>
              <span className="site-demo-select-wrap">
                <i className="site-demo-swatch" style={{ backgroundColor: combination[garment].hex }} aria-hidden="true"/>
                <select value={combination[garment].hex} onChange={event => {
                  const hex = event.target.value;
                  setCombination(current => changeDemoColour(current, garment, hex));
                }}>
                  {options.map(colour => <option value={colour.hex} key={colour.hex}>{t(colour.name)}</option>)}
                </select>
              </span>
            </label>
            <div className="site-demo-swatches" role="group" aria-label={t(labels[garment])}>
              {options.map(colour => <button key={colour.hex} type="button" className="site-demo-colour" title={t(colour.name)} aria-label={t(colour.name)} aria-pressed={combination[garment].hex === colour.hex} style={{ "--demo-swatch": colour.hex } as CSSProperties} onClick={() => setCombination(current => changeDemoColour(current, garment, colour.hex))}/>)}
            </div>
          </div>;
        })}
        <button type="button" className="site-demo-reset" onClick={() => setCombination(initialDemoCombination())}>{marketingText(language, "demoReset")}</button>
      </div>
    </div>
    <figcaption className="site-demo-caption">
      <div><span className="site-demo-check" aria-hidden="true">✓</span><strong>{marketingText(language, "demoGuide")}</strong></div>
      <p aria-live="polite" aria-atomic="true">{DEMO_GARMENTS.map(garment => t(combination[garment].name)).join(" · ")}</p>
      <a href="/colour-combinations" className="site-demo-note">{marketingText(language, "demoNote")} <Icon name="arrow-up-right"/></a>
    </figcaption>
  </figure>;
}
