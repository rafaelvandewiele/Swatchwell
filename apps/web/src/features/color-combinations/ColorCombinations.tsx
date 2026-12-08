import { useState } from "react";
import { Icon } from "../../components/Icon";
import { LayeredOutfitIllustration, useGarmentVectors } from "../../components/OutfitIllustration";
import { useI18n } from "../../lib/i18n";
import { StudioSwatches } from "./StudioSwatches";
import { changeStudioColour, initialStudioCombination, STUDIO_GARMENTS, STUDIO_LABELS, studioOptions, studioPresets } from "./studio-model";
import { studioText } from "./studio-copy";
import type { FirstGarment } from "./color-combinations";
import "./ColorCombinations.css";

export default function ColorCombinations() {
  const { t,language } = useI18n();
  const [combination,setCombination]=useState(initialStudioCombination);
  const [anchor,setAnchor]=useState<FirstGarment>("upper");
  const {vectors,illustrationsLoading}=useGarmentVectors();
  return <div className="page-content colour-combinations-page">
    <header className="colour-combinations-heading">
      <div><div className="eyebrow">{t("CURATED COLOUR PAIRINGS")}</div><h1>{t("Colour combinations")}</h1><p>{studioText(language,"intro")}</p></div>
      <button type="button" className="colour-combinations-reset" onClick={()=>{setAnchor("upper");setCombination(initialStudioCombination());}}><Icon name="refresh"/> {t("Start over")}</button>
    </header>
    <section className="colour-combinations-panel studio-dashboard">
      <div className="colour-combinations-controls">
        <h2>{studioText(language,"palette")}</h2>
        <div className="studio-anchor" role="group" aria-label={studioText(language,"anchor")}><span>{studioText(language,"anchor")}</span>{(["upper","trousers"] as const).map(garment=><button type="button" aria-pressed={anchor===garment} key={garment} onClick={()=>setAnchor(garment)}>{t(STUDIO_LABELS[garment])}</button>)}</div>
        <p>{studioText(language,"adjust")}</p>
        <div className="studio-dashboard-presets" role="group" aria-label={studioText(language,"presetTitle")}>{studioPresets().map(({label,combination:preset})=><button type="button" key={preset.id} aria-pressed={combination.id===preset.id} onClick={()=>setCombination(preset)}><span aria-hidden="true">{STUDIO_GARMENTS.map(g=><i key={g} style={{backgroundColor:preset[g].hex}}/>)}</span>{studioText(language,label)}</button>)}</div>
        <div className="studio-dashboard-choices">{STUDIO_GARMENTS.map(garment=><StudioSwatches key={garment} label={t(STUDIO_LABELS[garment])} selected={combination[garment]} options={studioOptions(combination,garment,"full",anchor)} showName onSelect={hex=>setCombination(current=>changeStudioColour(current,garment,hex,"full",anchor))}/>)}</div>
        <div className="approved-combination-note"><strong>{t("Why these colours work")}</strong><p aria-live="polite">{language==="en"?combination.note:studioText(language,"guidance")}</p></div>
      </div>
      <div className="colour-combinations-preview">
        <div className="colour-combinations-preview-header"><span>{t("OUTFIT PREVIEW")}</span><small>{t("Live colour preview")}</small></div>
        <figure className="complete-outfit-preview" aria-label={t("Your complete combination")}>
          <LayeredOutfitIllustration colours={combination} vectors={vectors} loading={illustrationsLoading}/>
          <figcaption className="complete-outfit-palette" aria-live="polite">{STUDIO_GARMENTS.map(garment=><div key={garment}><span className="complete-outfit-swatch" style={{backgroundColor:combination[garment].hex}} aria-hidden="true"/><span><strong>{t(STUDIO_LABELS[garment])}</strong><small>{t(combination[garment].name)}</small></span></div>)}</figcaption>
        </figure>
      </div>
    </section>
    <p className="colour-combinations-disclaimer">{studioText(language,"guidance")}</p>
  </div>;
}
