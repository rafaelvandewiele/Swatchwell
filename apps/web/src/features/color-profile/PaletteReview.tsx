import {useState} from "react";
import {getPaletteReviewOptions,getSubSeasonLabel,type SeasonalProfile,type SubSeason} from "@swatchwell/color-engine";
import {useI18n} from "../../lib/i18n";

/** A separate user decision, never a hidden adjustment to questionnaire answers. */
export function PaletteReview({profile,saving,disabled,backLabel,onBack,onSave}:{
  profile:SeasonalProfile;saving:boolean;disabled:boolean;backLabel:string;
  onBack:()=>void;onSave:(choice:SubSeason|null)=>void;
}){
  const {t}=useI18n();
  const [choice,setChoice]=useState<SubSeason|null>(profile.preferredSubSeason??null);
  const {automatic,palettes}=getPaletteReviewOptions(profile);
  const blocked=saving||disabled;
  return <section className="profile-wizard palette-review">
    <div className="eyebrow">{t("REVIEW YOUR COLOURS")}</div>
    <h2>{t("Compare your colour palettes")}</h2>
    <p>{t("Automatic recommendation:")} <strong>{t(getSubSeasonLabel(automatic.subSeason))}</strong> · {t("Result confidence:")} {t(automatic.confidence)}</p>
    {automatic.status==="needs_review"&&<p>{t("This is a provisional recommendation. Compare the palettes in daylight before relying on it.")}</p>}
    {automatic.evidence?.temperatureAmbiguous&&<p>{t("Your answers do not clearly distinguish warm from cool colours. Compare both temperature families before choosing a palette.")}</p>}
    <p>{t("Compare the fabrics or clothes you actually wear near your face. Choose a palette that suits you, or keep the automatic recommendation. Your questionnaire answers are not changed.")}</p>
    <button className={"palette-review-auto"+(choice===null?" selected":"")} type="button" aria-pressed={choice===null} disabled={blocked}
      onClick={()=>setChoice(null)}>{t("Use automatic recommendation")}</button>
    <div className="palette-review-grid" role="group" aria-label={t("Compare your colour palettes")}>
      {palettes.map(palette=><button type="button" key={palette.subSeason} className={"palette-review-card"+(choice===palette.subSeason?" selected":"")}
        aria-pressed={choice===palette.subSeason} disabled={blocked} onClick={()=>setChoice(palette.subSeason)}>
        <strong>{t(palette.label)}</strong>
        <span className="palette-review-swatches" aria-hidden="true">{palette.colors.map((color,index)=><span key={index} style={{backgroundColor:color.hex}}/>)}</span>
        {palette.subSeason===automatic.subSeason?<small>{t("Automatic recommendation")}</small>:automatic.evidence?.alternative===palette.subSeason?<small>{t("Alternative match")}</small>:null}
      </button>)}
    </div>
    <p role="status">{t("Palette to save:")} <strong>{t(getSubSeasonLabel(choice??automatic.subSeason))}</strong>{choice!==null?" · "+t("Your selected styling palette"):""}</p>
    <div className="profile-navigation">
      <button className="profile-reset-button" type="button" disabled={saving} onClick={onBack}>{t(backLabel)}</button>
      <button className="primary-button" type="button" disabled={blocked} onClick={()=>onSave(choice)}>{saving?t("Saving…"):t("Save colour profile")}</button>
    </div>
  </section>;
}
