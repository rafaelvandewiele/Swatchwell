import { SwatchSelect } from "../../components/SwatchSelect";
import { Icon } from "../../components/Icon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColorSeason } from "@swatchwell/color-engine";
import { generateOutfits, isBaseTop } from "@swatchwell/outfit-engine";
import { useI18n, translateCategory } from "../../lib/i18n";
import ProfileSelector from "../style-profiles/ProfileSelector";
import { useStyleProfiles } from "../style-profiles/useStyleProfiles";
import { prepareStyleGeneration, resolveProfile } from "../style-profiles/profiles";
import { profileText } from "../style-profiles/profile-copy";
import { supabase } from "../../lib/supabase";
import { loadUserStyleData } from "../../lib/user-style-data";
import { useStyleDataRefresh } from "../../lib/use-style-data-refresh";
import { getWardrobePhotoUrl } from "../../lib/wardrobe-photos";
import { toGeneratorWardrobe, sortOutfitLayers, type WardrobeGarment } from "../wardrobe/wardrobe-adapter";
import {
  createEmptyWeeklyPlan,
  generateWeeklyOutfits,
  getOutfitForDay,
  getWeekStartKey,
  normalizeWeeklyPlan,
  parseLocalDate,
  regenerateDayOutfit,
  sanitizeWeeklyPlanForWardrobe,
  assignOutfitToDay,
  PLANNER_OCCASIONS,
  PLANNER_WEATHER,
  type PlannedDay,
} from "./planner";
import "./WeeklyPlanner.css";
import { isGarmentAvailable, type GarmentStatusRecord, type OutfitWearRecord } from "../outfit-history/rotation";
import {useWearHistory,localWearDate,wearMessage} from "../outfit-history/useWearHistory";

function isMissingRotationMigration(message: string): boolean {
  return /user_garment_statuses|user_outfit_wear_events|user_outfit_rotation_settings|schema cache|does not exist|42P01|PGRST205/i.test(message);
}

interface StoredWardrobeItem extends WardrobeGarment {
  imageKey?: string;
}

interface WeeklyPlannerProps {
  isPremium: boolean;
  onSignIn: () => void;
  onOpenWardrobe: () => void;
  accountId:string|null;
}

function formatWeekLabel(weekStart: string, language: string): string {
  const start = parseLocalDate(weekStart);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const locale = language === "nl" ? "nl-BE" : language === "fr" ? "fr-BE" : language === "de" ? "de-DE" : "en-GB";
  const first = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(start);
  const last = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(end);
  return `${first} – ${last}`;
}

function formatDayLabel(date: string, language: string): { weekday: string; date: string } {
  const parsed = parseLocalDate(date);
  const locale = language === "nl" ? "nl-BE" : language === "fr" ? "fr-BE" : language === "de" ? "de-DE" : "en-GB";
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: "long" }).format(parsed),
    date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(parsed),
  };
}

function toDbDays(days: PlannedDay[]) {
  return days.map((day) => ({
    date: day.date,
    occasion: day.occasion,
    weather: day.weather,
    pinned: day.pinned,
    item_ids: day.itemIds,
    worn_at: day.wornAt,
  }));
}

export default function WeeklyPlanner({ isPremium, onSignIn, onOpenWardrobe, accountId }: WeeklyPlannerProps) {
  const { t, language } = useI18n();
  const translationRef=useRef(t);
  useEffect(()=>{translationRef.current=t;},[t]);
  const m = (key: Parameters<typeof profileText>[1]) => profileText(language,key);
  const [userId, setUserId] = useState<string | null>(null);
  const wear=useWearHistory<OutfitWearRecord>(accountId,isPremium,"revision");
  const [weekStart, setWeekStart] = useState(() => getWeekStartKey(new Date()));
  const [days, setDays] = useState<PlannedDay[]>(() => createEmptyWeeklyPlan(getWeekStartKey(new Date())).days);
  const [wardrobe, setWardrobe] = useState<StoredWardrobeItem[]>([]);
  const [garmentStatuses, setGarmentStatuses] = useState<GarmentStatusRecord[]>([]);
  const [season, setSeason] = useState<ColorSeason | undefined>();
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [refreshingDay, setRefreshingDay] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [hasSavedPlan, setHasSavedPlan] = useState(false);
  const [repeatAvoidanceWeeks, setRepeatAvoidanceWeeks] = useState<0 | 2 | 4>(4);
  const [recentHistory, setRecentHistory] = useState<PlannedDay[]>([]);
  const loadGeneration = useRef(0);
  const mounted=useRef(false),writeBusy=useRef(false),pendingPlanRefresh=useRef(false);
  const [planLoaded,setPlanLoaded]=useState(false);
  const [planStamp,setPlanStamp]=useState<{id:string;revision:number;week:string}|null>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;loadGeneration.current++;};},[]);
  const styleState = useStyleProfiles(userId,isPremium);
  const styleProfile = styleState.profile;
  const styleBlocked = isPremium && (styleState.error || Boolean(styleState.selection && !styleProfile));
  const [dayOverrides, setDayOverrides] = useState<Record<string,string>>({});

  const generatorWardrobe = useMemo(
    () => toGeneratorWardrobe(wardrobe).filter((item) => isGarmentAvailable(garmentStatuses.find((status) => status.item_id === item.id)?.status)),
    [wardrobe, garmentStatuses],
  );
  const hasPlannerTop = generatorWardrobe.some(isBaseTop);
  const hasPlannerTrousers = generatorWardrobe.some((item) => item.category === "pants");
  const hasPlannerSweater = generatorWardrobe.some((item) => item.category === "sweater");
  const hasPlannerShoes = generatorWardrobe.some((item) => item.category === "shoes");
  const outfitOptions = useMemo(() => {
    if (styleState.loading || styleBlocked) return [];
    const prepared = prepareStyleGeneration(generatorWardrobe,styleProfile);
    return generateOutfits(prepared.wardrobe,{limit:50,requireCompleteLayers:true,...prepared.options,...(season?{season}:{})});
  },[generatorWardrobe,season,styleProfile,styleState.loading,styleBlocked]);

  const loadWeek = useCallback(async (id: string, targetWeek: string, isActive: () => boolean) => {
    if (!supabase) return;
    const request = ++loadGeneration.current;
    setLoading(true);
    setHasSavedPlan(false);setPlanLoaded(false);setPlanStamp(null);
    setRecentHistory([]);
    setDays(createEmptyWeeklyPlan(targetWeek).days);
    setError("");
    try {
      const historyStart = parseLocalDate(targetWeek);
      historyStart.setDate(historyStart.getDate() - 28);
      const historyStartKey = `${historyStart.getFullYear()}-${String(historyStart.getMonth() + 1).padStart(2, "0")}-${String(historyStart.getDate()).padStart(2, "0")}`;
      const styleData = await loadUserStyleData();
      if (!isActive() || request !== loadGeneration.current) return;
      const { data: currentAuth } = await supabase.auth.getUser();
      if (!isActive() || request !== loadGeneration.current) return;
      if(currentAuth.user?.id!==id||!currentAuth.user.email_confirmed_at)throw new Error(translationRef.current("The weekly plan could not be loaded."));
      if (styleData?.userId !== id) throw new Error(translationRef.current("Your wardrobe could not be loaded. Please refresh."));
      setWardrobe(styleData.wardrobe as StoredWardrobeItem[]);
      const { data: statusRows, error: statusError } = await supabase.from("user_garment_statuses").select("item_id,status").eq("user_id", id);
      if (statusError && !isMissingRotationMigration(statusError.message)) throw statusError;
      if (!isActive() || request !== loadGeneration.current) return;
      setGarmentStatuses((statusRows ?? []) as GarmentStatusRecord[]);
      setSeason(styleData.colorProfile?.analysis?.season);
      const availableIds = new Set((styleData.wardrobe as StoredWardrobeItem[]).map((item) => item.id));

      const [planResult, historyResult] = await Promise.all([
        supabase.from("user_weekly_plans").select("id,plan_revision,days,repeat_avoidance_weeks").eq("user_id", id).eq("week_start", targetWeek).maybeSingle(),
        supabase.from("user_weekly_plans").select("days").eq("user_id", id).gte("week_start", historyStartKey).lt("week_start", targetWeek),
      ]);
      if (!isActive() || request !== loadGeneration.current) return;
      if (planResult.error || historyResult.error) {
        const dbError = planResult.error ?? historyResult.error;
        const message = dbError?.message ?? "";
        const migrationMissing = /user_weekly_plans|schema cache|does not exist|42P01|PGRST205/i.test(message);
        setDays(createEmptyWeeklyPlan(targetWeek).days);
        setRecentHistory([]);
        setHasSavedPlan(false);
        setError(migrationMissing
          ? translationRef.current("Your wardrobe is loaded, but cloud sync is unavailable until the weekly planner Supabase migration is applied.")
          : translationRef.current("Your wardrobe is loaded, but your saved weekly plan could not be reached."));
        return;
      }
      if (!isActive() || request !== loadGeneration.current) return;
      if(planResult.data&&(typeof planResult.data.id!=="string"||!Number.isSafeInteger(planResult.data.plan_revision)||planResult.data.plan_revision<0))throw new Error(translationRef.current("The weekly plan could not be loaded."));
      const normalized = normalizeWeeklyPlan(targetWeek, planResult.data?.days);
      const sanitized = sanitizeWeeklyPlanForWardrobe(normalized, availableIds, toGeneratorWardrobe(styleData.wardrobe as StoredWardrobeItem[])).days;
      const historical = (historyResult.data ?? []).flatMap((row) => Array.isArray(row.days) ? row.days : []).flatMap((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
        const item = entry as Record<string, unknown>;
        if (typeof item.date !== "string" || !Array.isArray(item.item_ids ?? item.itemIds)) return [];
        const ids = (item.item_ids ?? item.itemIds) as unknown[];
        const itemIds = ids.filter((value): value is string => typeof value === "string" && availableIds.has(value));
        if (itemIds.length < 2 || itemIds.length !== ids.length) return [];
        return [{ date: item.date, occasion: item.occasion === "Formal" || item.occasion === "Sport" || item.occasion === "Smart casual" || item.occasion === "School / work" ? item.occasion : "Everyday", weather: item.weather === "Warm" || item.weather === "Mild" || item.weather === "Cold" ? item.weather : "Any weather", pinned: item.pinned === true, itemIds, wornAt: typeof item.worn_at === "string" ? item.worn_at : null } as PlannedDay];
      });
      setRecentHistory(historical);
      const savedRepeatWindow = planResult.data?.repeat_avoidance_weeks;
      setRepeatAvoidanceWeeks(savedRepeatWindow === 0 || savedRepeatWindow === 2 ? savedRepeatWindow : 4);
      setDays(sanitized);
      setHasSavedPlan(Boolean(planResult.data));
      setPlanStamp(planResult.data?{id:planResult.data.id,revision:planResult.data.plan_revision,week:targetWeek}:null);
      setPlanLoaded(true);
    } catch (loadError) {
      if (isActive() && request === loadGeneration.current) setError(loadError instanceof Error ? loadError.message : translationRef.current("The weekly plan could not be loaded."));
    } finally {
      if (isActive() && request === loadGeneration.current) setLoading(false);
    }
  }, []);

  // The plan version belongs to the same render as its visible days.
  // A stale tab must never upsert over a newer worn marker or plan edit.
  const persist = useCallback(async (nextDays: PlannedDay[], nextWeekStart = weekStart, nextRepeatAvoidanceWeeks = repeatAvoidanceWeeks) => {
    if(!supabase||!userId||userId!==accountId||!isPremium||!planLoaded||loading||writeBusy.current||nextWeekStart!==weekStart)return false;
    const generation=loadGeneration.current,stamp=planStamp;
    if(stamp&&stamp.week!==nextWeekStart)return false;
    writeBusy.current=true;setSaving(true);pendingPlanRefresh.current=false;
    const current=()=>mounted.current&&generation===loadGeneration.current;
    try{
      const payload={days:toDbDays(nextDays),repeat_avoidance_weeks:nextRepeatAvoidanceWeeks};
      const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
      if(sessionError||sessionData.session?.user.id!==userId||!sessionData.session.user.email_confirmed_at||!current())throw new Error("account_changed");
      const result=stamp
       ? await supabase.from("user_weekly_plans").update(payload).eq("user_id",userId).eq("id",stamp.id).eq("week_start",nextWeekStart).eq("plan_revision",stamp.revision).select("id,plan_revision,days,repeat_avoidance_weeks").maybeSingle()
       : await supabase.from("user_weekly_plans").insert({user_id:userId,week_start:nextWeekStart,...payload}).select("id,plan_revision,days,repeat_avoidance_weeks").single();
      if(!current())return false;
      if(result.error||!result.data||typeof result.data.id!=="string"||!Number.isSafeInteger(result.data.plan_revision)||
       result.data.plan_revision!==(stamp?stamp.revision+1:0)||(stamp&&result.data.id!==stamp.id))throw result.error??new Error("plan_changed");
      setPlanStamp({id:result.data.id,revision:result.data.plan_revision,week:nextWeekStart});
      setDays(normalizeWeeklyPlan(nextWeekStart,result.data.days).days);
      setHasSavedPlan(true);setError("");return true;
    }catch{
      if(current()){
       setPlanLoaded(false);setHasSavedPlan(false);setPlanStamp(null);
       setError(wearMessage(language,"changed"));
      }
      return false;
    }finally{
      writeBusy.current=false;
      if(mounted.current)setSaving(false);
      const pending=pendingPlanRefresh.current;pendingPlanRefresh.current=false;
      if(current()&&pending)void loadWeek(userId,weekStart,()=>mounted.current);
    }
  },[userId,accountId,isPremium,planLoaded,loading,planStamp,weekStart,repeatAvoidanceWeeks,language,loadWeek]);

  useEffect(() => {
    if(!isPremium||!supabase||!accountId){
      setUserId(null);setPlanLoaded(false);setPlanStamp(null);setLoading(false);return;
    }
    const client=supabase;let active=true;
    setUserId(accountId);
    void loadWeek(accountId,weekStart,()=>active&&mounted.current);
    const {data:authListener}=client.auth.onAuthStateChange((_event,session)=>{
      if(!active)return;
      // Same-account token refreshes must not invalidate an in-flight save.
      if(session?.user.id===accountId&&session.user.email_confirmed_at)return;
      active=false;loadGeneration.current++;
      setUserId(null);setPlanLoaded(false);setPlanStamp(null);setHasSavedPlan(false);
      setDays(createEmptyWeeklyPlan(weekStart).days);setWardrobe([]);setRecentHistory([]);setPhotoUrls({});setLoading(false);
    });
    return()=>{active=false;loadGeneration.current++;authListener.subscription.unsubscribe();};
  },[isPremium,accountId,weekStart,loadWeek]);

  useEffect(() => {
    if (!userId || loading || !supabase) {
      setPhotoUrls({});
      return;
    }
    let active = true;
    void Promise.all(wardrobe.map(async (item) => {
      if (!item.imageKey) return null;
      try {
        const url = await getWardrobePhotoUrl(userId, item.id, item.imageKey);
        return url ? [item.id, url] as const : null;
      } catch {
        return null;
      }
    })).then((entries) => {
      if (active) setPhotoUrls(Object.fromEntries(entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null)));
    });
    return () => { active = false; };
  }, [userId, wardrobe, loading]);

  useEffect(() => {
    if (!isPremium || !userId || !supabase) return;
    let active=true;
    const channel = supabase
      .channel(`weekly-plan-${userId}-${weekStart}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "user_weekly_plans",
        filter: `user_id=eq.${userId}`,
      }, (payload) => {
        if(!active)return;
        const row = payload.new as {week_start?:string};
        const previous=payload.old as {week_start?:string};
        if(row.week_start&&row.week_start!==weekStart&&previous.week_start!==weekStart)return;
        // Never patch a plan stamp independently of its rows. Reload both.
        if(writeBusy.current){pendingPlanRefresh.current=true;return;}
        void loadWeek(userId,weekStart,()=>mounted.current);
      })
      .subscribe();
    return () => {active=false;void supabase.removeChannel(channel);};
  }, [isPremium, userId, weekStart,loadWeek]);

  useStyleDataRefresh(isPremium?accountId:null,async()=>{
    if(!userId||!mounted.current)return;
    if(writeBusy.current){pendingPlanRefresh.current=true;return;}
    await loadWeek(userId,weekStart,()=>mounted.current);
  },loading||saving||generating||wear.busy);

  const changeDay = async (index: number, patch: Partial<PlannedDay>) => {
    if(!planLoaded||writeBusy.current)return;
    if((patch.occasion!==undefined||patch.weather!==undefined)&&(styleState.loading||styleBlocked))return;
    try {
      let next = days.map((day, dayIndex) => dayIndex === index ? { ...day, ...patch } : day);
      const contextChanged = patch.occasion !== undefined || patch.weather !== undefined;
      if (contextChanged && !days[index].pinned && !days[index].wornAt && days[index].itemIds) {
        const cutoff = parseLocalDate(weekStart);
        cutoff.setDate(cutoff.getDate() - repeatAvoidanceWeeks * 7);
        const history = repeatAvoidanceWeeks === 0 ? [] : recentHistory.filter((entry) => parseLocalDate(entry.date) >= cutoff);
        next = regenerateDayOutfit(generatorWardrobe, season, next, index, history, styleProfile).days;
      }
      setDays(next);
      await persist(next);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("Your weekly plan could not be updated."));
    }
  };

  const generateWeek = async () => {
    if (styleState.loading||styleBlocked||!planLoaded||writeBusy.current) return;
    if (!hasPlannerTop || !hasPlannerTrousers || !hasPlannerSweater || !hasPlannerShoes) {
      setError(t("Add at least one shirt, T-shirt or polo, a sweater, trousers and shoes to generate complete outfits."));
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const cutoff = parseLocalDate(weekStart);
      cutoff.setDate(cutoff.getDate() - repeatAvoidanceWeeks * 7);
      const history = repeatAvoidanceWeeks === 0 ? [] : recentHistory.filter((entry) => parseLocalDate(entry.date) >= cutoff);
      const generated = generateWeeklyOutfits(generatorWardrobe, season, days, history, styleProfile);
      setDays(generated.days);
      await persist(generated.days);
      const assignedDays = generated.days.filter((day) => day.itemIds?.length).length;
      if (assignedDays < 7) setError(t("Your wardrobe has too few distinct combinations for all seven days. Some days have been left empty."));
      else if (generated.repeatConflicts.length) setError(t("Not enough unique combinations remain to avoid every recent outfit."));
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : t("The weekly plan could not be generated."));
    } finally {
      setGenerating(false);
    }
  };

  const regenerateDay = async (index: number) => {
    if (days[index]?.pinned || days[index]?.wornAt || styleState.loading||styleBlocked||!planLoaded||writeBusy.current) return;
    const override = dayOverrides[days[index].date];
    if (override && override !== "inherit" && !styleState.profiles.some(p=>p.id===override)) { setError(m("missing")); return; }
    const profile = override === undefined || override === "inherit" ? styleProfile : resolveProfile(styleState.profiles,override);
    setGenerating(true);
    setRefreshingDay(index);
    setError("");
    try {
      const cutoff = parseLocalDate(weekStart);
      cutoff.setDate(cutoff.getDate() - repeatAvoidanceWeeks * 7);
      const history = repeatAvoidanceWeeks === 0 ? [] : recentHistory.filter((entry) => parseLocalDate(entry.date) >= cutoff);
      const generated = regenerateDayOutfit(generatorWardrobe, season, days, index, history, profile);
      const next = generated.days;
      if (!next[index]?.itemIds) throw new Error(t("Your wardrobe does not contain enough pieces for a complete outfit."));
      setDays(next);
      await persist(next);
      if (generated.repeatConflict) setError(t("No different complete outfit is available for this day. Your current outfit has been kept; add more wardrobe combinations to refresh it."));
      else setDayOverrides(current=>{const next={...current};delete next[days[index].date];return next;});
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : t("The outfit could not be regenerated."));
    } finally {
      setGenerating(false);
      setRefreshingDay(null);
    }
  };

  const assignOutfit = async (index: number, outfitId: string) => {
    if(days[index]?.wornAt||!planLoaded||writeBusy.current)return;
    const selected = outfitOptions.find((outfit) => outfit.id === outfitId);
    if (!selected) return;
    const next = assignOutfitToDay(days, index, selected.items.map((item) => item.id));
    setDays(next);
    await persist(next);
  };

  const clearDay = async (index: number) => {
    if(days[index]?.wornAt||!planLoaded||writeBusy.current)return;
    const next = days.map((day, dayIndex) => dayIndex === index ? { ...day, itemIds: null, pinned: false, wornAt: null } : day);
    setDays(next);
    await persist(next);
  };

  const markWorn = async (index: number) => {
    const day=days[index],stamp=planStamp;
    if(!day||!userId||userId!==accountId||!isPremium||!wear.ready||!planLoaded||!stamp||stamp.week!==weekStart||writeBusy.current)return;
    if(!day.wornAt&&(!day.itemIds?.length||day.date>localWearDate()))return;
    const generation=loadGeneration.current,current=()=>mounted.current&&generation===loadGeneration.current;
    writeBusy.current=true;setSaving(true);setError("");pendingPlanRefresh.current=false;
    try{
      const base={planId:stamp.id,planRevision:stamp.revision,wornOn:day.date};
      if(day.wornAt)await wear.mutate({action:"planner_undo",...base});
      else await wear.mutate({action:"planner_mark",...base,entryId:crypto.randomUUID(),itemIds:day.itemIds!,
        name:day.itemIds!.map(id=>wardrobe.find(item=>item.id===id)?.name).filter(Boolean).join(" + ")});
      // No optimistic worn marker: always reload the committed plan after
      // success, conflict or an uncertain response. Never replay a command.
    }finally{
      const reload=current();
      writeBusy.current=false;pendingPlanRefresh.current=false;
      if(mounted.current)setSaving(false);
      if(reload)await loadWeek(userId,weekStart,()=>mounted.current);
    }
  };

  const changeRepeatAvoidance = async (value: string) => {
    if(!planLoaded||writeBusy.current)return;
    const next = value === "0" ? 0 : value === "2" ? 2 : 4;
    const previous = repeatAvoidanceWeeks;
    setRepeatAvoidanceWeeks(next);
    try {
      if(!await persist(days, weekStart, next))setRepeatAvoidanceWeeks(previous);
    } catch (saveError) {
      setRepeatAvoidanceWeeks(previous);
      setError(saveError instanceof Error ? saveError.message : t("Your weekly plan could not be saved."));
    }
  };

  const moveWeek = (offset: number) => {
    const date = parseLocalDate(weekStart);
    date.setDate(date.getDate() + offset * 7);
    setWeekStart(getWeekStartKey(date));
  };

  const hasAnyOutfit = days.some((day) => day.itemIds?.length);
  const editDisabled=loading||saving||generating||!planLoaded;

  if (!supabase) {
    return <div className="page-content weekly-planner-page"><div className="weekly-planner-error">{t("Account storage is not configured.")}</div></div>;
  }

  if (!userId && !loading) {
    return (
      <div className="page-content weekly-planner-page">
        <section className="weekly-planner-gate">
          <div className="eyebrow">{t("SWATCHWELL PREMIUM")}</div>
          <h1>{t("Sign in to sync your week.")}</h1>
          <p>{t("Your weekly plans are saved securely to your account and available on your other devices.")}</p>
          <button className="primary-button" type="button" onClick={onSignIn}>{t("Sign in")}</button>
        </section>
      </div>
    );
  }

  return (
    <div className="page-content weekly-planner-page">
      <header className="weekly-planner-intro">
        <div>
          <div className="eyebrow">{t("SWATCHWELL PREMIUM · YOUR WEEK")}</div>
          <h1>{t("A week,")} <em>{t("well dressed.")}</em></h1>
          <p>{t("Seven days of considered outfits, selected from the pieces you already own. Pin the looks you love and refresh the rest.")}</p>
        </div>
      </header>

      {userId && isPremium && <ProfileSelector state={styleState} disabled={loading||saving||generating}/>}
      <div className="weekly-planner-toolbar">
        <div className="weekly-planner-week-switch">
          <button type="button" onClick={() => moveWeek(-1)} disabled={loading || saving || generating} aria-label={t("Previous week")}><Icon name="arrow-left"/></button>
          <strong>{formatWeekLabel(weekStart, language)}</strong>
          <button type="button" onClick={() => moveWeek(1)} disabled={loading || saving || generating} aria-label={t("Next week")}><Icon name="arrow-right"/></button>
          <button type="button" onClick={() => setWeekStart(getWeekStartKey(new Date()))} disabled={loading || saving || generating}>{t("This week")}</button>
        </div>
        <div className="weekly-planner-actions">
          <label className="weekly-planner-repeat">{t("Avoid recent repeats")}<SwatchSelect value={String(repeatAvoidanceWeeks)} onValueChange={(event) => void changeRepeatAvoidance(event)} disabled={editDisabled}><option value="0">{t("Off")}</option><option value="2">{t("2 weeks")}</option><option value="4">{t("4 weeks")}</option></SwatchSelect></label>
          <span className="weekly-planner-status">{loading ? t("Loading your week...") : saving ? t("Saving...") : hasSavedPlan ? t("Synced to your account") : t("Not saved yet")}</span>
          <button className="primary-button" type="button" onClick={() => void generateWeek()} disabled={editDisabled || styleState.loading || styleBlocked || !hasPlannerTop || !hasPlannerTrousers || !hasPlannerSweater || !hasPlannerShoes}>
            {generating ? t("Creating your week...") : t("Generate my week")}
          </button>
        </div>
      </div>

      {error && <div className="weekly-planner-error" role="alert">{error} {!planLoaded&&userId&&<button type="button" disabled={saving||loading} onClick={()=>void loadWeek(userId,weekStart,()=>mounted.current)}>{wearMessage(language,"reload")}</button>}</div>}
      {wear.problem&&<div className="weekly-planner-error" role="alert">{wearMessage(language,wear.problem)} <button type="button" onClick={wear.reload} disabled={wear.busy}>{wearMessage(language,"reload")}</button></div>}
      {wear.legacy&&<p role="status">{wearMessage(language,"legacy")}</p>}
      {!loading && wardrobe.length > 0 && (!hasPlannerTop || !hasPlannerTrousers || !hasPlannerSweater || !hasPlannerShoes) && <div className="weekly-planner-error" role="status">{t("The planner needs a shirt, T-shirt or polo, a sweater, trousers and shoes. Add the missing pieces to your wardrobe.")}</div>}

      {!loading && wardrobe.length === 0 && (
        <div className="weekly-planner-empty">
          <h2>{t("Your wardrobe comes first.")}</h2>
          <p>{t("Add a shirt, T-shirt or polo, a sweater, trousers and shoes. Swatchwell needs all four pieces to build a complete outfit.")}</p>
          <button className="primary-button" type="button" onClick={onOpenWardrobe}>{t("Open my wardrobe")}</button>
        </div>
      )}

      <div className="weekly-planner-grid">
        {days.map((day, index) => {
          const label = formatDayLabel(day.date, language);
          const outfitItems = getOutfitForDay(day, generatorWardrobe);
          return (
            <article className={`weekly-planner-day ${day.pinned ? "is-pinned" : ""}`} key={day.date}>
              <div className="weekly-planner-day-header">
                <div>
                  <span>{label.date}</span>
                  <h2>{label.weekday}</h2>
                  {day.wornAt && <small className="weekly-planner-worn">{t("Worn")}</small>}
                </div>
                <button className="weekly-planner-pin" type="button" aria-pressed={day.pinned} aria-label={day.pinned ? t("Unpin outfit") : t("Pin outfit")} title={day.pinned ? t("Unpin outfit") : t("Pin outfit")} onClick={() => void changeDay(index, { pinned: !day.pinned })} disabled={editDisabled || !day.itemIds}>
                  {day.pinned ? "◆" : "◇"}
                </button>
              </div>

              <SwatchSelect value={day.occasion} onValueChange={(event) => void changeDay(index, { occasion: event as PlannedDay["occasion"] })} disabled={editDisabled || styleState.loading || styleBlocked} aria-label={t("Day context")}>
                {PLANNER_OCCASIONS.map((occasion) => <option key={occasion} value={occasion}>{t(occasion)}</option>)}
              </SwatchSelect>
              <SwatchSelect value={day.weather} onValueChange={(event) => void changeDay(index, { weather: event as PlannedDay["weather"] })} disabled={editDisabled || styleState.loading || styleBlocked} aria-label={t("Weather preference")}>
                {PLANNER_WEATHER.map((weather) => <option key={weather} value={weather}>{t(weather)}</option>)}
              </SwatchSelect>

              <SwatchSelect
                className="weekly-planner-outfit-picker"
                value={outfitOptions.find((outfit) => outfit.items.length === day.itemIds?.length && outfit.items.every((item) => day.itemIds?.includes(item.id)))?.id ?? ""}
                onValueChange={(event) => void assignOutfit(index, event)}
                disabled={editDisabled || Boolean(day.wornAt) || outfitOptions.length === 0}
                aria-label={t("Choose an outfit for this day")}
              >
                <option value="">{t("Choose an outfit")}</option>
                {outfitOptions.map((outfit) => <option key={outfit.id} value={outfit.id}>{outfit.items.map((item) => item.name).join(" + ")}</option>)}
              </SwatchSelect>

              {outfitItems.length > 0 ? (
                <div className="weekly-planner-outfit">
                  {sortOutfitLayers(outfitItems).map((item) => {
                    const wardrobeItem = wardrobe.find((entry) => entry.id === item.id);
                    return (
                      <div className="weekly-planner-garment" key={item.id}>
                        <div className="weekly-planner-swatch" style={{ backgroundColor: item.color }}>
                          {photoUrls[item.id] ? <img src={photoUrls[item.id]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                        </div>
                        <div>
                          <strong>{item.name}</strong>
                          <small>{translateCategory(wardrobeItem?.category ?? item.category, t)}</small>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="weekly-planner-empty">{t("No outfit assigned yet. Generate your week to fill this day.")}</div>
              )}

              {!day.pinned && !day.wornAt && !styleState.loading && !styleState.error && (styleState.profiles.length>0 || dayOverrides[day.date]!==undefined) && <label className="style-override">{m("override")}<SwatchSelect value={dayOverrides[day.date]??"inherit"} disabled={loading||saving||generating} onValueChange={event=>setDayOverrides(current=>({...current,[day.date]:event}))}>
                <option value="inherit">{m("inherit")}</option><option value="">{m("noProfile")}</option>
                {styleState.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                {dayOverrides[day.date]&&dayOverrides[day.date]!=="inherit"&&!styleState.profiles.some(p=>p.id===dayOverrides[day.date])&&<option value={dayOverrides[day.date]}>{m("missing")}</option>}
              </SwatchSelect></label>}
              <div className="weekly-planner-day-actions">
                {(outfitItems.length > 0 || day.wornAt) && <button type="button" onClick={() => void markWorn(index)} disabled={editDisabled || !wear.ready || !planStamp || (!day.wornAt&&day.date>localWearDate())}>{day.wornAt ? t("Undo worn") : t("Mark as worn")}</button>}
                {outfitItems.length > 0 && <button type="button" onClick={() => void clearDay(index)} disabled={editDisabled||Boolean(day.wornAt)}>{t("Clear day")}</button>}
                <button type="button" onClick={() => void regenerateDay(index)} disabled={editDisabled || styleState.loading || styleBlocked || day.pinned || Boolean(day.wornAt) || wardrobe.length === 0}>
                  {refreshingDay === index ? t("Refreshing...") : `↻ ${t("Refresh this day")}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {hasAnyOutfit && <p className="weekly-planner-notice">{t("Your plan is stored in your Swatchwell account and syncs across devices. Pinned outfits stay in place when you generate the week again. Day context and temperature preference influence the outfit ranking; temperature is a manual preference, not a live weather forecast.")}</p>}
    </div>
  );
}
