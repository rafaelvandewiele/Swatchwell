import { useEffect, useRef, useState } from "react";

import type {
  SeasonalProfile,
  ColorSeason,
  PaletteColorCategory,
  SubSeason,
} from "@swatchwell/color-engine";

import {
  getSubSeasonalPalette,
  getSubSeasonLabel,
  withPreferredPalette,
} from "@swatchwell/color-engine";
import { COLOUR_CLARITY_SWATCHES, GUIDED_SEASONAL_QUESTIONS as QUESTIONS, guidedProfile, guidedAnswer, withGuidedAnswer, GUIDED_COMPARISON_INSTRUCTIONS, GUIDED_SCREEN_NOTE } from "@swatchwell/color-engine";

import { createColorProfile } from "./color-profile";
import { supabase } from "../../lib/supabase";
import { loadUserStyleData } from "../../lib/user-style-data";
import { readWebColourSnapshot, saveWebColourChange, ColourSyncConflict, type ColourSnapshot } from "../../lib/colour-sync";
import type { StoredColorProfile } from "./color-profile";
import { useStyleDataRefresh } from "../../lib/use-style-data-refresh";

import { useI18n } from "../../lib/i18n";
import "./ColorProfile.css";
import {PaletteReview} from "./PaletteReview";

const INITIAL_PROFILE: SeasonalProfile = {
  undertone: "uncertain",
  value: "uncertain",
  chroma: "uncertain",
  contrast: "uncertain",
  comparisons: {},
  assessmentVersion: 3,
};


const SEASON_DETAILS: Record<
  ColorSeason,
  { subtitle: string; description: string }
> = {
  spring: {
    subtitle: "Warm · Light · Clear",
    description:
      "Explore warm, lighter and clearer colour combinations.",
  },
  summer: {
    subtitle: "Cool · Light · Soft",
    description:
      "Explore cooler, lighter and more muted colour combinations.",
  },
  autumn: {
    subtitle: "Warm · Deep · Soft",
    description:
      "Explore warm, deeper and more muted colour combinations.",
  },
  winter: {
    subtitle: "Cool · Deep · Clear",
    description:
      "Explore cooler, deeper and clearer colour combinations.",
  },
};

const CATEGORY_DETAILS: {
  key: PaletteColorCategory;
  title: string;
  description: string;
}[] = [
  {
    key: "neutral",
    title: "Neutrals",
    description: "The foundation of your wardrobe.",
  },
  {
    key: "accent",
    title: "Accent colours",
    description: "Colours that add depth and variety.",
  },
  {
    key: "statement",
    title: "Statement colours",
    description: "Distinctive colours for stronger combinations.",
  },
];

function SeasonalPaletteDisplay({ subSeason }: { subSeason: import('@swatchwell/color-engine').SubSeason }) {
  const { t } = useI18n();
  const palette = getSubSeasonalPalette(subSeason);

  return (
    <section className="seasonal-palette">
      <div className="seasonal-palette-heading">
        <div className="eyebrow">{t("YOUR COLOUR SELECTION")}</div>
        <h3>{t("The")} {t(getSubSeasonLabel(palette.subSeason))} {t("palette")}</h3>
        <p>
          {t("Twelve curated colours to use as inspiration when")}
          {t("building your wardrobe.")}
        </p>
      </div>

      {CATEGORY_DETAILS.map((category) => {
        const colors = palette.colors.filter(
          (color) => color.category === category.key,
        );

        return (
          <div className="palette-category" key={category.key}>
            <div className="palette-category-heading">
              <div>
                <h4>{t(category.title)}</h4>
                <p>{t(category.description)}</p>
              </div>
              <span>{String(colors.length).padStart(2, "0")} {t("COLOURS")}</span>
            </div>

            <div className="seasonal-color-grid">
              {colors.map((color) => (
                <article className="seasonal-color-card" key={color.hex}>
                  <div
                    className="seasonal-color-swatch"
                    style={{ backgroundColor: color.hex }}
                    aria-label={`${t(color.name)}, ${color.hex}`}
                    title={`${t(color.name)} — ${color.hex}`}
                  />
                  <div className="seasonal-color-details">
                    <strong>{t(color.name)}</strong>
                    <span>{color.hex}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export default function ColorProfile({accountId}: {accountId?:string|null} = {}) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<SeasonalProfile>(INITIAL_PROFILE);
  const [storedProfile, setStoredProfile] = useState<ReturnType<typeof createColorProfile> | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(0);
  const [reviewOpen,setReviewOpen]=useState(false);
  const [error, setError] = useState("");
  const loadVersion = useRef(0);
  const baseline = useRef<ColourSnapshot | null>(null);
  const ownerId = useRef<string | null>(null);
  const [account,setAccount]=useState<string|null>(null);
  const [dirty,setDirty]=useState(false);
  const [ready,setReady]=useState(false);
  const [loadFailed,setLoadFailed]=useState(false);
  const dirtyRef=useRef(false),saveBusy=useRef(false);
  const reloadRef=useRef<()=>Promise<void>>(async()=>{});
  function setDraftDirty(value:boolean){dirtyRef.current=value;setDirty(value);}

  const currentQuestion = QUESTIONS[Math.min(step,QUESTIONS.length-1)];
  const result = saved ? storedProfile?.analysis ?? null : null;
  const characteristics = result?.evidence?.characteristics ?? profile;

  useEffect(()=>{
    const client=supabase;
    if(!client){setLoading(false);setError(t("Account storage is not configured."));return;}
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let requestedAccount:string|null|undefined;
    async function loadProfile(){
      if(!active||dirtyRef.current||saveBusy.current)return;
      const version=++loadVersion.current;
      baseline.current=null;
      const current=()=>active&&version===loadVersion.current;
      setLoading(true);setReady(false);setLoadFailed(false);setReviewOpen(false);
      try{
        const data=await loadUserStyleData();
        const {data:authData,error:authError}=await client.auth.getUser();
        if(authError)throw authError;
        if(!current())return;
        if(!authData.user?.email_confirmed_at){
          ownerId.current=null;setAccount(null);setStoredProfile(null);setProfile(INITIAL_PROFILE);setSaved(false);setStep(0);
          setError(t("Sign in to create and save your personal colour profile."));
          return;
        }
        // A verified account without a matching cloud load is a recoverable
        // read failure, not a sign-out. Do not retain a different owner's view.
        if(ownerId.current!==null&&ownerId.current!==authData.user.id){
          ownerId.current=null;setAccount(null);setStoredProfile(null);setProfile(INITIAL_PROFILE);setSaved(false);setStep(0);
        }
        if(!data||data.userId!==authData.user.id)throw new Error('Account data unavailable.');
        requestedAccount=data.userId;
        const snapshot=await readWebColourSnapshot(data.userId,current);
        if(!current())return;
        baseline.current=snapshot;
        ownerId.current=data.userId;setAccount(data.userId);
        const candidate=snapshot.value&&typeof snapshot.value==='object'&&!Array.isArray(snapshot.value)
          ?snapshot.value as Partial<StoredColorProfile>:null;
        if(candidate?.profile&&typeof candidate.profile==="object"){
          const restored=createColorProfile(candidate.profile);
          setStoredProfile({...restored,updatedAt:typeof candidate.updatedAt==="string"?candidate.updatedAt:restored.updatedAt});
          setProfile(restored.profile);setSaved(true);
        }else{setStoredProfile(null);setProfile(INITIAL_PROFILE);setSaved(false);}
        setStep(0);setReady(true);setError("");
      }catch{if(current()){setLoadFailed(true);setError(t("Your colour profile could not be loaded. Please try again."));}}
      finally{if(current())setLoading(false);}
    }
    reloadRef.current=loadProfile;
    function acceptSession(id:string|null,event:string,defer:boolean){
      if(!active)return;
      if(id===requestedAccount){
        if(event==="USER_UPDATED"&&!dirtyRef.current&&!saveBusy.current){
          if(timer!==undefined)clearTimeout(timer);
          timer=setTimeout(()=>{if(active)void loadProfile();},0);
        }
        return;
      }
      requestedAccount=id;loadVersion.current++;baseline.current=null;ownerId.current=null;saveBusy.current=false;setDraftDirty(false);
      setAccount(null);setReady(false);setLoadFailed(false);setStoredProfile(null);setProfile(INITIAL_PROFILE);setSaved(false);setSaving(false);setStep(0);setReviewOpen(false);setError("");setLoading(Boolean(id));
      if(timer!==undefined)clearTimeout(timer);
      if(id){
        if(defer)timer=setTimeout(()=>{if(active)void loadProfile();},0);
        else void loadProfile();
      }else setError(t("Sign in to create and save your personal colour profile."));
    }
    const {data:listener}=client.auth.onAuthStateChange((event,session)=>{
      acceptSession(session?.user.email_confirmed_at?session.user.id:null,event,true);
    });
    // INITIAL_SESSION and getSession are two ways to establish the same
    // owner, not two independent load triggers. The fallback covers missing
    // initial callbacks; whichever resolves first owns the initial read.
    void client.auth.getSession().then(({data,error})=>{
      if(!active||requestedAccount!==undefined)return;
      if(error)throw error;
      acceptSession(data.session?.user.email_confirmed_at?data.session.user.id:null,"INITIAL_SESSION",false);
    }).catch(()=>{
      if(active&&requestedAccount===undefined){
        setLoadFailed(true);setLoading(false);
        setError(t("Your colour profile could not be loaded. Please try again."));
      }
    });
    return()=>{active=false;loadVersion.current++;baseline.current=null;ownerId.current=null;reloadRef.current=async()=>{};if(timer!==undefined)clearTimeout(timer);listener.subscription.unsubscribe();};
  },[]);

  useStyleDataRefresh(accountId===undefined?account:accountId,()=>reloadRef.current(),loading||saving||dirty);


  function updateAnswer(value: string) {
    if(saveBusy.current||loading||loadFailed)return;
    setDraftDirty(true);
    setProfile(current => withGuidedAnswer(current,currentQuestion.key,value));
    setSaved(false);
    setStoredProfile(null);
    setError("");
  }

  async function changeProfile(next:StoredColorProfile|null,expected:ColourSnapshot,version:number){
    const userId=expected.owner;
    const current=()=>version===loadVersion.current&&ownerId.current===userId&&baseline.current===expected;
    if(!current()||saveBusy.current||loading||!ready)return;
    try{
      saveBusy.current=true;setSaving(true);setError("");
      const confirmed=await saveWebColourChange(userId,expected,next,current);
      if(!current())return;
      baseline.current=confirmed;
      setStoredProfile(next);setSaved(next!==null);setDraftDirty(false);setReviewOpen(false);
      setProfile(next?.profile??INITIAL_PROFILE);setStep(0);
    }catch(error){
      if(current())setError(t(error instanceof ColourSyncConflict
        ?"Your colour profile changed on another device. Reload the latest profile before trying again."
        :next===null?"Your profile could not be removed. Please try again."
        :"Your profile could not be saved. Check your connection and sign-in status."));
    }finally{
      if(version===loadVersion.current&&ownerId.current===userId){saveBusy.current=false;setSaving(false);}
    }
  }

  async function saveProfile(choice:SubSeason|null){
    const expected=baseline.current;
    if(!expected||expected.owner!==ownerId.current||!ready||loading||saveBusy.current){
      if(!loading&&!saveBusy.current)setError(t("Sign in to create and save your personal colour profile."));
      return;
    }
    await changeProfile(createColorProfile(withPreferredPalette(profile,choice)),expected,loadVersion.current);
  }

  function confirmReset(){
    const expected=baseline.current;
    const version=loadVersion.current;
    if(!expected||expected.owner!==ownerId.current||!ready||loading||saveBusy.current)return;
    if(window.confirm(t("Reset your saved colour profile?")))void changeProfile(null,expected,version);
  }

  function discardAnswers(){
    if(!dirtyRef.current||saveBusy.current)return;
    if(!window.confirm(t("Discard unsaved answers and reload the latest profile?")))return;
    setDraftDirty(false);void reloadRef.current();
  }

  return (
    <div className="page-content subpage color-profile-page">
      <section className="color-profile-intro">
        <div className="eyebrow">{t("YOUR PERSONAL COLOUR JOURNEY")}</div>
        <h1>
          {t("Understand your")} <em>{t("colours.")}</em>
        </h1>
        <p className="welcome-copy">
          {t("Explore your personal colour characteristics and discover a palette to guide your wardrobe.")}
        </p>
      </section>

      {error && <p className="profile-error" role="alert">{error}</p>}
      {error&&!dirty&&(account||loadFailed)&&<button className="profile-reset-button" type="button" disabled={saving||loading} onClick={()=>void reloadRef.current()}>{t("Reload colour profile")}</button>}

      {loading ? (
        <section className="profile-wizard">
          <p>{t("Loading your account colour profile…")}</p>
        </section>
      ) : (saved&&result&&reviewOpen)||(!saved&&step===QUESTIONS.length) ? (
        <>
          <PaletteReview profile={profile} saving={saving} disabled={!ready||loadFailed}
            backLabel={saved?"Cancel":"Previous"}
            onBack={()=>{if(saved){setReviewOpen(false);setDraftDirty(false);}else setStep(QUESTIONS.length-1);}}
            onSave={choice=>void saveProfile(choice)}/>
          {dirty&&account&&<button className="profile-reset-button" type="button" disabled={saving} onClick={discardAnswers}>{t("Discard unsaved changes")}</button>}
        </>
      ) : saved && result ? (
        <>
          <section className="profile-result">
            <div className="eyebrow">{t("YOUR CURRENT PROFILE")}</div>

            {result.season ? (
              <>
                <h2>{t(getSubSeasonLabel(result.subSeason))}</h2>
                <p>{t(SEASON_DETAILS[result.season].subtitle)}</p>
                <p>{t(SEASON_DETAILS[result.season].description)}</p>
                {result.selection?
                  <p>{t("Your selected styling palette")} · {t("Automatic recommendation:")} {t(getSubSeasonLabel(result.selection.recommendedSubSeason))}</p>
                  : <p>{t("Result confidence:")} {t(result.confidence)}</p>}
              </>
            ) : (
              <>
                <h2>{t(getSubSeasonLabel(result.subSeason))}</h2>
                <p>{t("This is a starting recommendation based on the answers available. You can refine it by updating your answers.")}</p>
              </>
            )}

            {result.evidence ? <div className="guided-result-note">
              <p>{t("Answers with usable evidence:")} {result.evidence.answered}/{result.evidence.total}</p>
              {result.status==="needs_review"&&<p>{t("This is a provisional recommendation. Compare the palettes in daylight before relying on it.")}</p>}
              {result.evidence.conflicting&&<p>{t("Some of your answers contradict one another. Repeat the comparisons in consistent lighting.")}</p>}
              {!result.selection&&result.evidence.temperatureAmbiguous&&<p>{t("Your answers do not clearly distinguish warm from cool colours. Compare both temperature families before choosing a palette.")}</p>}
              {!result.selection&&result.evidence.alternative&&<p>{t("Also compare:")} <strong>{t(getSubSeasonLabel(result.evidence.alternative))}</strong></p>}
            </div> : <p>{t("This profile uses the earlier four-question analysis. Edit your profile to try the expanded assessment.")}</p>}
            <div className="profile-characteristics">
              <div>
                <span>{t("Undertone")}</span>
                <strong>{t(characteristics.undertone)}</strong>
              </div>
              <div>
                <span>{t("Depth")}</span>
                <strong>{t(characteristics.value)}</strong>
              </div>
              <div>
                <span>{t("Clarity")}</span>
                <strong>{t(characteristics.chroma)}</strong>
              </div>
              <div>
                <span>{t("Contrast")}</span>
                <strong>{t(characteristics.contrast)}</strong>
              </div>
            </div>

            <div className="profile-actions">
              <button className="profile-reset-button" type="button" disabled={saving||!ready}
                onClick={()=>{setDraftDirty(true);setReviewOpen(true);}}>{t("This palette does not suit me")}</button>
              <button
                className="primary-button"
                type="button"
                onClick={() => {setDraftDirty(true);setProfile(guidedProfile);setSaved(false);setStep(0);}}
                disabled={saving||!ready}
              >
                {t("Edit profile")}
              </button>

              <button
                className="profile-reset-button"
                type="button"
                onClick={confirmReset}
                disabled={saving||!ready}
              >
                {t("Reset profile")}
              </button>
            </div>
          </section>

          <SeasonalPaletteDisplay subSeason={result.subSeason} />
        </>
      ) : (
        <section className="profile-wizard">
          <div className="profile-progress">
           <span>{t("STEP")} {step + 1} {t("OF")} {QUESTIONS.length}</span>
            <div>
              <span
                style={{
                  width: `${((step + 1) / QUESTIONS.length) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="eyebrow">
            {t("PERSONAL COLOUR CHARACTERISTICS")}
          </div>

          <h2>{t(currentQuestion.title)}</h2>
          <p>{t(currentQuestion.description)}</p>

          {step===0&&<p className="guided-instructions">{t(GUIDED_COMPARISON_INSTRUCTIONS)}</p>}
          {currentQuestion.comparison&&<div className="guided-comparison">
            {[currentQuestion.comparison.first,currentQuestion.comparison.second].map((group,index)=><div className="guided-comparison-group" key={group.label}>
              <div className="guided-comparison-colours" aria-hidden="true">{group.colours.map(colour=><span key={colour} style={{backgroundColor:colour}}/>)}</div>
              <strong>{index+1}. {t(group.label)}</strong>
            </div>)}
            <p>{t(GUIDED_SCREEN_NOTE)}</p>
          </div>}
          {currentQuestion.key === "chroma" && (
            <div className="clarity-comparison" aria-label={t("Your colour clarity")}>
              <div className="clarity-group">
                <strong>{t("Soft")}</strong>
                <div className="clarity-swatches">
                  {COLOUR_CLARITY_SWATCHES.soft.map((colour, index) => (
                    <span key={colour} role="img" aria-label={`${t("Soft")} ${index + 1}`} style={{ backgroundColor: colour }} />
                  ))}
                </div>
              </div>
              <div className="clarity-group">
                <strong>{t("Clear")}</strong>
                <div className="clarity-swatches">
                  {COLOUR_CLARITY_SWATCHES.clear.map((colour, index) => (
                    <span key={colour} role="img" aria-label={`${t("Clear")} ${index + 1}`} style={{ backgroundColor: colour }} />
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="profile-options">
            {currentQuestion.options.map((option) => (
              <button
                key={option.value}
                type="button"
                className={
                  guidedAnswer(profile,currentQuestion.key) === option.value
                    ? "profile-option selected"
                    : "profile-option"
                }
                aria-pressed={guidedAnswer(profile,currentQuestion.key)===option.value}
                onClick={() => updateAnswer(option.value)}
                disabled={saving||loadFailed}
              >
                <span className="profile-option-radio" />
                <span>
                  <strong>{t(option.label)}</strong>
                  {option.detail&&<small>{t(option.detail)}</small>}
                </span>
              </button>
            ))}
          </div>

          <div className="profile-navigation">
            <button
              type="button"
              className="profile-reset-button"
              disabled={step === 0||saving||loadFailed}
              onClick={() => setStep((current) => current - 1)}
            >
              {t("Previous")}
            </button>

            <button type="button" className="primary-button"
              onClick={()=>{if(!loadFailed){setDraftDirty(true);setStep(current=>Math.min(current+1,QUESTIONS.length));}}}
              disabled={saving||loadFailed}>{t("Continue")}</button>
          </div>
          {dirty&&account&&<button className="profile-reset-button" type="button" disabled={saving} onClick={discardAnswers}>{t("Discard unsaved changes")}</button>}
        </section>
      )}

      <p className="profile-disclaimer">
        {t("This twelve-profile seasonal system is an experimental styling guide, not a scientific assessment or a definitive determination of personal colour suitability.")}
      </p>
    </div>
  );
}
