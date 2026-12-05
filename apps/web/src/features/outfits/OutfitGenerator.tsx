import { PATTERN_LABELS } from "@swatchwell/shared";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { loadUserStyleData, saveUserStyleData } from "../../lib/user-style-data";
import { getWardrobePhotoUrl } from "../../lib/wardrobe-photos";
import { useI18n } from "../../lib/i18n";
import ProfileSelector, { ProfileMatch } from "../style-profiles/ProfileSelector";
import { useStyleProfiles } from "../style-profiles/useStyleProfiles";
import { prepareStyleGeneration, type StyleProfile } from "../style-profiles/profiles";
import { profileText } from "../style-profiles/profile-copy";

import {
  type ColorSeason,
} from "@swatchwell/color-engine";

import {
  generateOutfits,
  type OutfitRecommendation,
} from "@swatchwell/outfit-engine";
import { reconcileSavedOutfits, type StoredOutfit } from "./saved-outfits";

import { getSeasonLabel } from "../color-profile/color-profile";

import {
  toGeneratorWardrobe,
  sortOutfitLayers,
  type WardrobeGarment,
} from "../wardrobe/wardrobe-adapter";

import "./OutfitGenerator.css";
import { filterRecentOutfits, isGarmentAvailable, outfitSignature, type GarmentStatusRecord, type OutfitWearRecord } from "../outfit-history/rotation";

interface StoredWardrobeItem extends WardrobeGarment {
  brand: string;
  notes: string;
  imageKey: string;
  createdAt: number;
}


function isMissingRotationMigration(message: string): boolean {
  return /user_garment_statuses|user_outfit_wear_events|user_outfit_rotation_settings|schema cache|does not exist|42P01|PGRST205/i.test(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function isOutfitRecommendation(
  value: unknown,
): value is OutfitRecommendation {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    typeof value.score === "number" &&
    typeof value.rating === "string" &&
    Array.isArray(value.items) &&
    value.items.every(
      (item: unknown) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.category === "string" &&
        typeof item.color === "string",
    ) &&
    Array.isArray(value.explanation) &&
    value.explanation.every(
      (note: unknown) => typeof note === "string",
    )
  );
}

function OutfitCard({
  outfit,
  index,
  photoUrls,
  isSaved,
  onToggleSave,
  onMarkWorn,
  isPremium,
  profile,
}: {
  outfit: OutfitRecommendation;
  index: number;
  photoUrls: Record<string, string>;
  isSaved: boolean;
  onToggleSave: () => void;
  onMarkWorn: () => void;
  isPremium: boolean;
  profile?: StyleProfile | null;
}) {
  const { t } = useI18n();

  return (
    <article className="outfit-card">
      <div className="outfit-card-top">
        <div>
          <span className="outfit-eyebrow">
            {t("OUTFIT")} {String(index + 1).padStart(2, "0")}
          </span>

          <h3>{t("Your combination")}</h3>
        </div>

        <div className="outfit-score">
          <strong>{outfit.score}</strong>
          <span>/ 100</span>
        </div>
      </div>

      <div className="outfit-rating">
        {t(outfit.rating)} {t("colour compatibility")}
      </div>

      <div className="outfit-items">
        {sortOutfitLayers(outfit.items).map((item) => (
          <div className="outfit-item" key={item.id}>
            <div className="outfit-item-visual">
              {photoUrls[item.id] ? (
                <img
                  className="outfit-item-image"
                  src={photoUrls[item.id]}
                  alt={item.name}
                  loading="lazy"
                />
              ) : (
                <div
                  className="outfit-item-swatch"
                  style={{ backgroundColor: item.color }}
                />
              )}
            </div>

            <div className="outfit-item-details">
              <strong>{item.name}</strong>
              <span>{t(item.category)}{item.pattern && PATTERN_LABELS[item.pattern] ? ' · ' + t(PATTERN_LABELS[item.pattern]) : ''}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="outfit-explanation outfit-style-commentary">
        <span>{t("THE STYLE NOTES")}</span>
        <p>{t(outfit.harmony.styleCommentary)}</p>
      </div>

      <div className="outfit-explanation">
        <span>{t("THE COLOUR NOTES")}</span>

        {outfit.explanation.map((note, noteIndex) => (
          <p key={noteIndex}>
            {note.startsWith("Seasonal palette compatibility:")
              ? `${t("Seasonal palette compatibility")}${note.slice("Seasonal palette compatibility".length)}`
              : t(note)}
          </p>
        ))}
      </div>

      {profile && <ProfileMatch items={outfit.items} profile={profile} />}
      {isPremium && <button className="outfit-mark-worn-button" type="button" onClick={onMarkWorn}>{t("Mark as worn")}</button>}

      <button
        className={`outfit-save-button ${isSaved ? "is-saved" : ""}`}
        onClick={onToggleSave}
        type="button"
        aria-label={isSaved ? t("Remove saved outfit") : t("Save outfit")}
      >
        <span>{isSaved ? "♥" : "♡"}</span>
        {isSaved ? t("Saved to favourites") : t("Save outfit")}
      </button>
    </article>
  );
}

function generateForStyle(
  wardrobe: StoredWardrobeItem[],
  season: ColorSeason | undefined,
  statuses: GarmentStatusRecord[],
  includeUnavailable: boolean,
  history: OutfitWearRecord[],
  repeatDays: number,
  profile: StyleProfile | null,
) {
  const available = toGeneratorWardrobe(wardrobe).filter(item =>
    isGarmentAvailable(statuses.find(status => status.item_id === item.id)?.status, includeUnavailable && !profile));
  const prepared = prepareStyleGeneration(available, profile);
  const generated = generateOutfits(prepared.wardrobe, {
    limit: 50, requireCompleteLayers: true, ...prepared.options, ...(season ? { season } : {}),
  });
  const today = new Date().toISOString().slice(0, 10);
  const recent = filterRecentOutfits(history, today, repeatDays);
  const signatures = new Set(recent.map(entry => outfitSignature(entry.item_ids)));
  return generated.filter(outfit => !signatures.has(outfitSignature(outfit.items.map(item => item.id))));
}

export default function OutfitGenerator({ isPremium = false }: { isPremium?: boolean }) {
  const { t, language } = useI18n();
  const m = (key: Parameters<typeof profileText>[1]) => profileText(language,key);
  const [wardrobe, setWardrobe] = useState<StoredWardrobeItem[]>([]);
  const [savedOutfits, setSavedOutfits] = useState<StoredOutfit[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [garmentStatuses, setGarmentStatuses] = useState<GarmentStatusRecord[]>([]);
  const [wearHistory, setWearHistory] = useState<OutfitWearRecord[]>([]);
  const [repeatDays, setRepeatDays] = useState(7);
  const [includeUnavailable, setIncludeUnavailable] = useState(false);
  const styleState = useStyleProfiles(userId, isPremium);
  const styleProfile = styleState.profile;
  const [previewSelection, setPreviewSelection] = useState("");
  const [previewRequest, setPreviewRequest] = useState<string|null>(null);
  const previewProfile = styleState.profiles.find(p => p.id === previewRequest) ?? null;

  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>(
    {},
  );

  const [season, setSeason] = useState<ColorSeason | undefined>(undefined);

  const [saveError, setSaveError] = useState("");

  // Load account-specific wardrobe and saved outfits.
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    let generation = 0;

    async function loadForUser(id: string | null) {
      const current = ++generation;
      setUserId(id);
      setLoadedUserId(null);
      setWardrobe([]);
      setSavedOutfits([]);
      setSeason(undefined);
      setGarmentStatuses([]);
      setWearHistory([]);
      setRepeatDays(7);
      setSaveError("");
      setLoading(Boolean(id));

      if (!id) {
        setLoading(false);
        return;
      }

      try {
        const data = await loadUserStyleData();
        if (!active || current !== generation || data?.userId !== id) return;

        setWardrobe(data.wardrobe as StoredWardrobeItem[]);
        setSavedOutfits(
          (data.savedOutfits as StoredOutfit[]).filter(
            (entry) => isRecord(entry) && isOutfitRecommendation(entry.outfit),
          ),
        );
        setSeason(data.colorProfile?.analysis?.season);
        const [statusResult, historyResult, profileResult] = await Promise.all([
          supabase.from("user_garment_statuses").select("item_id,status").eq("user_id", id),
          supabase.from("user_outfit_wear_events").select("id,item_ids,outfit_name,worn_on").eq("user_id", id).order("worn_on", { ascending: false }),
          supabase.from("user_outfit_rotation_settings").select("repeat_days").eq("user_id", id).maybeSingle(),
        ]);
        if (!active || current !== generation) return;
        if (statusResult.error && !isMissingRotationMigration(statusResult.error.message)) throw statusResult.error;
        if (historyResult.error && !isMissingRotationMigration(historyResult.error.message)) throw historyResult.error;
        if (profileResult.error && !isMissingRotationMigration(profileResult.error.message)) throw profileResult.error;
        setGarmentStatuses((statusResult.data ?? []) as GarmentStatusRecord[]);
        setWearHistory((historyResult.data ?? []) as OutfitWearRecord[]);
        setRepeatDays([0,7,14,30].includes(profileResult.data?.repeat_days) ? profileResult.data!.repeat_days : 7);
        setLoadedUserId(id);
      } catch {
        if (active && current === generation) {
          setSaveError(t("Your personal style data could not be loaded. Please refresh."));
        }
      } finally {
        if (active && current === generation) setLoading(false);
      }
    }

    let scheduled: number | undefined;
    let requestedAccount: string | null | undefined;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.email_confirmed_at ? session.user.id : null;
      if (id === requestedAccount) return;
      requestedAccount = id;
      if (scheduled !== undefined) window.clearTimeout(scheduled);
      // Do not call another Supabase auth operation inside its callback lock.
      scheduled = window.setTimeout(() => { if (active) void loadForUser(id); }, 0);
    });

    return () => {
      active = false;
      generation++;
      if (scheduled !== undefined) window.clearTimeout(scheduled);
      data.subscription.unsubscribe();
    };
  }, []);

  // Load photos belonging to the signed-in wardrobe.
  useEffect(() => {
    let cancelled = false;

    setPhotoUrls({});

    async function loadPhotos() {
      const entries = await Promise.all(
        wardrobe.map(async (item) => {
          const url = await getWardrobePhotoUrl(userId!, item.id, item.imageKey);
          if (!url) return null;
          return [item.id, url] as const;
        }),
      );

      if (cancelled) {
        return;
      }

      setPhotoUrls(Object.fromEntries(
        entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null),
      ));
    }

    if (userId && !loading) void loadPhotos();
    return () => {
      cancelled = true;
    };
  }, [wardrobe, userId, loading]);

  // Generate outfit recommendations with the same core rules for every profile.
  const result = useMemo(() => {
    if (loading || styleState.loading || (userId && loadedUserId!==userId)) return { outfits: [] as OutfitRecommendation[], error: "" };
    try {
      return {outfits: generateForStyle(wardrobe, season, garmentStatuses, isPremium && includeUnavailable, wearHistory, repeatDays, styleProfile), error: ""};
    } catch {
      return {outfits: [] as OutfitRecommendation[], error: t("Some wardrobe items have invalid data. Please review your wardrobe.")};
    }
  }, [wardrobe, season, garmentStatuses, isPremium, includeUnavailable, wearHistory, repeatDays, styleProfile, styleState.loading, loading, userId, loadedUserId, t]);
  const preview = useMemo(() => {
    if (!isPremium || styleState.loading || styleState.error || loading || !userId || loadedUserId!==userId || previewRequest === null || (previewRequest !== "" && !previewProfile)) return null;
    try {
      return generateForStyle(wardrobe, season, garmentStatuses, false, wearHistory, repeatDays, previewProfile)[0] ?? null;
    } catch { return null; }
  }, [isPremium, styleState.loading, styleState.error, loading, previewRequest, previewProfile, wardrobe, season, garmentStatuses, wearHistory, repeatDays, userId, loadedUserId]);

    // Reconcile saved outfits with the current wardrobe.
    const reconciledSavedOutfits = useMemo(
      () => reconcileSavedOutfits(savedOutfits, wardrobe, season),
      [savedOutfits, wardrobe, season],
    );

    // Keep reconciled favourites in the active account.
    useEffect(() => {
      if (!userId || loading || loadedUserId !== userId) return;
      if (JSON.stringify(savedOutfits) === JSON.stringify(reconciledSavedOutfits)) return;
      void saveUserStyleData({ savedOutfits: reconciledSavedOutfits }, userId).catch(() => {
        setSaveError(t("Your saved outfits could not be synchronised."));
      });
    }, [reconciledSavedOutfits, savedOutfits, userId, loadedUserId, loading]);

  const topCount = wardrobe.filter((item) =>
    ["Shirts", "T-shirts", "Polo shirts"].includes(item.category),
  ).length;

  const pantsCount = wardrobe.filter(
    (item) => item.category === "Trousers",
  ).length;

    async function markOutfitWorn(outfit: OutfitRecommendation) {
      if (!userId || !supabase) return;
      const date = new Date().toISOString().slice(0,10);
      const itemIds = outfit.items.map((item) => item.id);
      const { error } = await supabase.from("user_outfit_wear_events").insert({ user_id: userId, item_ids: itemIds, outfit_name: outfit.items.map((item) => item.name).join(" + "), worn_on: date });
      if (error) { setSaveError(error.message); return; }
      const { error: garmentError } = await supabase.from("user_garment_wear_events").upsert(itemIds.map((item_id) => ({ user_id: userId, item_id, worn_on: date })), { onConflict: "user_id,item_id,worn_on", ignoreDuplicates: true });
      if (garmentError) { setSaveError(garmentError.message); return; }
      setWearHistory((current) => [{ id: crypto.randomUUID(), item_ids: itemIds, outfit_name: outfit.items.map((item) => item.name).join(" + "), worn_on: date }, ...current]);
      setSaveError("");
    }

    async function toggleSavedOutfit(outfit: OutfitRecommendation) {
      if (!userId || loading || loadedUserId !== userId) return;

      const alreadySaved = reconciledSavedOutfits.some(
        (saved) => saved.outfit.id === outfit.id,
      );
      const updated = alreadySaved
        ? reconciledSavedOutfits.filter((saved) => saved.outfit.id !== outfit.id)
        : [...reconciledSavedOutfits, { outfit }];

      try {
        await saveUserStyleData({ savedOutfits: updated }, userId);
        setSavedOutfits(updated);
        setSaveError("");
      } catch {
        setSaveError(t("Your changes could not be saved. Please try again."));
      }
    }

  async function refreshWardrobe() {
    if (!userId) return;
    try {
      const data = await loadUserStyleData();
      if (!data || data.userId !== userId) return;
      setWardrobe(data.wardrobe as StoredWardrobeItem[]);
      setSavedOutfits(
        (data.savedOutfits as StoredOutfit[]).filter(
          (entry) => isRecord(entry) && isOutfitRecommendation(entry.outfit),
        ),
      );
      setSeason(data.colorProfile?.analysis?.season);
      setLoadedUserId(userId);
      setSaveError("");
    } catch {
      setSaveError(t("Your wardrobe could not be refreshed."));
    }
  }

  function isOutfitSaved(outfitId: string) {
    return reconciledSavedOutfits.some(
      (saved) => saved.outfit.id === outfitId,
    );
  }

  if (!userId && !loading) {
    return (
      <div className="page-content subpage outfit-generator-page">
        <section className="outfit-intro">
          <h1>{t("Your outfits")}</h1>
          <p>{t("Sign in through your profile to access your personal wardrobe and saved outfits.")}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="page-content subpage outfit-generator-page">
      <section className="outfit-intro">
        <div className="eyebrow">
          {t("YOUR PERSONAL STYLING ASSISTANT")}
        </div>

        <h1>
          {t("Get dressed with")} <em>{t("intention.")}</em>
        </h1>

        <p>
          {t("Thoughtfully combined outfits, created from the pieces you already own.")}
        </p>

        <button
          className="primary-button"
          onClick={refreshWardrobe}
          type="button"
        >
          {t("Refresh wardrobe")} <span>↻</span>
        </button>

        <p className="outfit-profile-status">
          {season
            ? `${t("Personalised for your")} ${t(getSeasonLabel(season))} ${t("colour profile")}`
            : t("Create a colour profile to personalise your outfit suggestions.")}
        </p>
      </section>

      {isPremium && <section className="outfit-rotation-controls"><label><input type="checkbox" checked={includeUnavailable && !styleProfile} disabled={Boolean(styleProfile)||styleState.loading} onChange={(event) => setIncludeUnavailable(event.target.checked)} /> {t("Include unavailable garments")}</label><label>{t("Avoid recent repeats")} <select value={repeatDays} onChange={async (event) => { const value=Number(event.target.value); setRepeatDays(value); if(userId&&supabase){const {error}=await supabase.from("user_outfit_rotation_settings").upsert({user_id:userId,repeat_days:value,updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error)setSaveError(error.message);} }}><option value={0}>{t("Off")}</option><option value={7}>{t("7 days")}</option><option value={14}>{t("14 days")}</option><option value={30}>{t("30 days")}</option></select></label></section>}

      {isPremium && userId && <>
        <ProfileSelector state={styleState} disabled={loading}/>
        {styleProfile && <p className="style-available-note">{m("availableOnly")}</p>}
        {!styleState.loading && !styleState.error && styleState.profiles.length > 0 && <section className="style-one-off">
          <h2>{m("oneOff")}</h2><p>{m("oneOffNote")}</p>
          <div className="style-one-off-controls">
            <label>{m("active")}<select value={previewSelection} disabled={loading} onChange={event=>{setPreviewSelection(event.target.value);setPreviewRequest(null);}}>
              <option value="">{m("noProfile")}</option>
              {styleState.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              {previewSelection && !styleState.profiles.some(p=>p.id===previewSelection) && <option value={previewSelection}>{m("missing")}</option>}
            </select></label>
            <button type="button" className="primary-button" disabled={loading||Boolean(previewSelection&&!styleState.profiles.some(p=>p.id===previewSelection))} onClick={()=>setPreviewRequest(previewSelection)}>{m("preview")}</button>
          </div>
          {previewRequest!==null && (preview?<OutfitCard outfit={preview} index={0} photoUrls={photoUrls} isSaved={isOutfitSaved(preview.id)} onToggleSave={()=>void toggleSavedOutfit(preview)} onMarkWorn={()=>void markOutfitWorn(preview)} isPremium={isPremium} profile={previewProfile}/>:<p role="status">{m("noPreview")}</p>)}
        </section>}
      </>}

      <section className="outfit-overview">
        <div>
          <span>{t("YOUR WARDROBE")}</span>
          <strong>{wardrobe.length}</strong>
          <small>{t("Available pieces")}</small>
        </div>

        <div>
          <span>{t("TOPS")}</span>
          <strong>{topCount}</strong>
          <small>{t("Shirts, T-shirts and polos")}</small>
        </div>

        <div>
          <span>{t("TROUSERS")}</span>
          <strong>{pantsCount}</strong>
          <small>{t("Available bottoms")}</small>
        </div>

        <div>
          <span>{t("COMBINATIONS")}</span>
          <strong>{result.outfits.length}</strong>
          <small>{t("Recommendations")}</small>
        </div>
      </section>

      {saveError && (
        <div className="outfit-message outfit-error">
          {saveError}
        </div>
      )}

      {result.error && (
        <div className="outfit-message outfit-error">
          {t(result.error)}
        </div>
      )}

      {reconciledSavedOutfits.length > 0 && (
        <section className="outfit-results saved-outfits-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                {t("YOUR PERSONAL COLLECTION")}
              </div>

              <h2>{t("Saved outfits")}</h2>
            </div>

            <span>{reconciledSavedOutfits.length} {t("favourites")}</span>
          </div>

          <div className="outfit-grid">
            {reconciledSavedOutfits.map((saved, index) => (
              <OutfitCard
                key={saved.outfit.id}
                outfit={saved.outfit}
                index={index}
                photoUrls={photoUrls}
                isSaved
                onToggleSave={() =>
                  toggleSavedOutfit(saved.outfit)
                }
                onMarkWorn={() => void markOutfitWorn(saved.outfit)}
                isPremium={isPremium}
              />
            ))}
          </div>
        </section>
      )}

      {!loading && !styleState.loading && !result.error && wardrobe.length === 0 && (
        <div className="outfit-empty">
          <span className="outfit-empty-icon">◇</span>

          <h2>{t("Your wardrobe awaits.")}</h2>

          <p>
            {t("Add clothing pieces to My Wardrobe before generating your first outfits.")}
          </p>
        </div>
      )}

      {!loading && !styleState.loading && !result.error &&
        wardrobe.length > 0 &&
        result.outfits.length === 0 && (
          <div className="outfit-empty">
            <span className="outfit-empty-icon">◇</span>

            <h2>{t("A few more essentials.")}</h2>

            <p>
              {styleProfile ? m("noMatch") : t("Add a shirt, T-shirt or polo, a sweater, trousers and shoes to build a complete outfit. Unavailable or recently worn combinations may be excluded.")}
            </p>
          </div>
        )}

      {result.outfits.length > 0 && (
        <section className="outfit-results">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                {t("CURATED FOR YOUR WARDROBE")}
              </div>

              <h2>{t("Your outfit suggestions")}</h2>
            </div>

            <span>{result.outfits.length} {t("combinations")}</span>
          </div>

          <div className="outfit-grid">
            {result.outfits.map((outfit, index) => (
              <OutfitCard
                key={outfit.id}
                outfit={outfit}
                index={index}
                photoUrls={photoUrls}
                isSaved={isOutfitSaved(outfit.id)}
                onToggleSave={() => toggleSavedOutfit(outfit)}
                onMarkWorn={() => void markOutfitWorn(outfit)}
                isPremium={isPremium}
                profile={styleProfile}
              />
            ))}
          </div>

          <p className="outfit-disclaimer">
            {t("Colour scores are experimental estimates based on perceptual colour differences and curated palette comparisons. They do not represent an objective measure of personal style.")}
          </p>
        </section>
      )}
    </div>
  );
}
