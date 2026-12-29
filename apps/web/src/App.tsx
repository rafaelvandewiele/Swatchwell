import { lazy, useEffect, useRef, useState } from 'react';

import "./App.css";
import { PRIMARY_SITE_ORIGIN } from "./lib/site-origins";
import "./responsive-polish.css";
import { Icon, type IconName } from "./components/Icon";
import { BrandLockup } from "./components/BrandLockup";
import { NavigationDisclosure } from "./components/NavigationDisclosure";
import { GarmentSilhouette } from "./components/GarmentSilhouette";

import { LanguageMenu } from "./components/LanguageMenu";
import PremiumFeatureGate from "./features/premium/PremiumFeatureGate";
import { isPremiumFeature } from "./features/premium/premium-access";
import { usePremiumAccess } from "./features/premium/usePremiumAccess";
import AuthPanel from "./features/auth/AuthPanel";
import MarketingSite from "./features/marketing/MarketingSite";
import { marketingText } from "./features/marketing/marketing-copy";
import DashboardStart from "./features/dashboard/DashboardStart";
import { ROUTES, authHref, isPublicPage, isAuthPage, isDashboardPage, pageFromPath, postAuthDestination, readAuthLink, returnPathFromSearch, type Page } from "./lib/routes";
import LegalPage from "./features/legal/LegalPage";
import WithdrawalPage,{WithdrawalLink} from "./features/legal/WithdrawalPage";
import {withdrawalCopy} from "../../../supabase/functions/_shared/withdrawal.mjs";
import { LEGAL_LINKS, getLegalDocument, legalKindForPage } from "./features/legal/legal-copy";
import { legalPoliciesPublished } from "./features/legal/operator-details";
import {PrivacySettingsLink} from "./components/DevicePrivacy";
import { supabase, initialAuthLink, accountDataClient } from "./lib/supabase";
import { profileInitialFrom } from "./features/settings/profile-settings";
import { initializeAuthOnce, resolveAuthCallbackFeedback, type AuthCallbackFeedback } from "./lib/auth-callback";
import { loadUserStyleData } from "./lib/user-style-data";
import { reconcileSavedOutfits } from "./features/outfits/saved-outfits";
import { useStyleDataConnection, useStyleDataRefresh } from "./lib/use-style-data-refresh";
import type { StoredColorProfile } from "./features/color-profile/color-profile";
import { getWardrobePhotoUrl } from "./lib/wardrobe-photos";

import {
  getSubSeasonalPalette,
  getAllSeasonalPalettes,
} from "@swatchwell/color-engine";

import { getSeasonLabel } from "./features/color-profile/color-profile";
import { useI18n, translateCategory, type Language } from "./lib/i18n";
import { RouteContent } from "./components/RouteContent";
import { publicMarketingMetadata, syncPublicMarketingMetadata } from "./lib/public-marketing-metadata.mjs";

// Marketing, auth, legal and withdrawal remain eager. Heavy workspace routes
// are fetched only when they are actually mounted (after the Premium gate).
const Wardrobe = lazy(() => import("./features/wardrobe/Wardrobe"));
const OutfitGenerator = lazy(() => import("./features/outfits/OutfitGenerator"));
const WeeklyPlanner = lazy(() => import("./features/weekly-planner/WeeklyPlanner"));
const WardrobeInsights = lazy(() => import("./features/wardrobe-insights/WardrobeInsights"));
const OutfitHistory = lazy(() => import("./features/outfit-history/OutfitHistory"));
const TravelCapsule = lazy(() => import("./features/travel-capsule/TravelCapsule"));
const ShoppingCheck = lazy(() => import("./features/shopping-check/ShoppingCheck"));
const StyleProfilesPage = lazy(() => import("./features/style-profiles/StyleProfilesPage"));
const ColorCombinations = lazy(() => import("./features/color-combinations/ColorCombinations"));
const ColorProfile = lazy(() => import("./features/color-profile/ColorProfile"));
const SettingsPage = lazy(() => import("./features/settings/SettingsPage"));

const navigation: { name: Page; icon: IconName }[] = [
  { name: "Overview", icon: "overview" },
  { name: "My wardrobe", icon: "wardrobe" },
  { name: "Color analysis", icon: "palette" },
  { name: "Outfits", icon: "outfits" },
  { name: "Weekly planner", icon: "calendar" },
  { name: "Wardrobe insights", icon: "chart" },
  { name: "Travel capsule", icon: "travel" },
  { name: "Shopping check", icon: "shopping" },
  { name: "Style profiles", icon: "profiles" },
  { name: "Outfit history", icon: "history" },
  { name: "Colour combinations", icon: "combinations" },
];

type WardrobeCategory =
  | "Shirts"
  | "T-shirts"
  | "Polo shirts"
  | "Sweaters"
  | "Knitwear"
  | "Trousers"
  | "Outerwear"
  | "Shoes"
  | "Accessories";

interface DashboardWardrobeItem {
  id: string;
  name: string;
  category: WardrobeCategory;
  color: string;
  extraColors?: string[];
  imageKey?: string;
}

function App() {
  const { t, language, setLanguage } = useI18n();
  const [page, setPage] = useState<Page>(() => initialAuthLink.callback ? "Auth callback" : pageFromPath(window.location.pathname));
  const activeNav = page;
  const [recoveryMode, setRecoveryMode] = useState(initialAuthLink.recovery);
  const [callbackReady, setCallbackReady] = useState(!initialAuthLink.callback || !supabase);
  const [callbackError, setCallbackError] = useState(initialAuthLink.error);
  const [callbackFeedback, setCallbackFeedback] = useState<AuthCallbackFeedback>(initialAuthLink.error ? "error" : initialAuthLink.callback ? "pending" : "idle");
  const [profileInitial, setProfileInitial] = useState("S");
  const profileInitialVersion=useRef(0);

  const [authReady, setAuthReady] = useState(!supabase);
  const [authenticatedUserId, setAuthenticatedUserId] = useState<string | null>(null);
  const authenticatedUserIdRef = useRef<string | null>(null);
  const [accountViewVersion, setAccountViewVersion] = useState(0);
  const accountViewVersionRef = useRef(0);
  const { access: premiumAccess, refresh: refreshPremiumAccess } = usePremiumAccess(authReady, isDashboardPage(page) ? authenticatedUserId : null, accountViewVersion, page);
  const isPremium = premiumAccess === "allowed";
  useStyleDataConnection(authReady&&!recoveryMode&&isDashboardPage(page)?authenticatedUserId:null);

  const [dashboardItems, setDashboardItems] = useState<
    DashboardWardrobeItem[]
  >([]);

  const [dashboardPhotos, setDashboardPhotos] = useState<
    Record<string, string>
  >({});
  const [savedOutfitCount, setSavedOutfitCount] = useState(0);
  const [dashboardReady,setDashboardReady]=useState(false);
  const [dashboardLoading,setDashboardLoading]=useState(false);
  const [dashboardError,setDashboardError]=useState(false);
  const [dashboardRefresh,setDashboardRefresh]=useState(0);
  const [colorProfile, setColorProfile] = useState<StoredColorProfile | null>(null);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    let eventVersion = 0;
    const client = supabase;

    const updateProfileInitial = (session: import('@supabase/supabase-js').Session | null) => {
      profileInitialVersion.current++;
      setProfileInitial(profileInitialFrom(session?.user.user_metadata?.first_name,session?.user.email));
    };

    const handleSession = (
      session: import('@supabase/supabase-js').Session | null,
      event?: string,
    ) => {
      if (!active) return;

      const nextUserId = session?.user.email_confirmed_at ? session.user.id : null;
      if (initialAuthLink.callback && !initialAuthLink.error && nextUserId) {
        setCallbackError(false);
        setCallbackFeedback("complete");
      }
      if (authenticatedUserIdRef.current !== nextUserId || event === 'SIGNED_OUT') {
        authenticatedUserIdRef.current = nextUserId;
        updateProfileInitial(nextUserId?session:null);
        accountViewVersionRef.current += 1;
        setAccountViewVersion(accountViewVersionRef.current);
        setAuthenticatedUserId(nextUserId);
        setDashboardReady(false);
        setDashboardError(false);
        setDashboardLoading(false);
        setDashboardItems([]);
        setDashboardPhotos({});
        setSavedOutfitCount(0);
        setColorProfile(null);
      }

      if (session && !session.user.email_confirmed_at) {
        setProfileInitial('S');
        setRecoveryMode(false);
        setAuthReady(false);

        window.setTimeout(() => {
          if (active) {
            void client.auth.signOut({ scope: 'local' }).then(({error}) => { if (active && error) setAuthReady(true); }).catch(() => { if (active) setAuthReady(true); });
          }
        }, 0);

        return;
      }

      // Do not overwrite a freshly saved profile with an older session JWT.
      setAuthReady(true);

      if (event === 'PASSWORD_RECOVERY' && nextUserId) {
        setRecoveryMode(true);
        setPage("Auth callback");
      } else if (event === 'SIGNED_OUT') {
        setRecoveryMode(false);
      }
    };

    const { data } = client.auth.onAuthStateChange((event, session) => {
      eventVersion++;
      handleSession(session, event);
    });

    // The SDK initializes and exchanges the PKCE code itself. Share its one
    // initialization promise across React effect replays; never exchange code manually.
    void (async () => {
      let initializationError: unknown = null;
      try {
        if (initialAuthLink.callback) {
          const { error } = await initializeAuthOnce(client.auth);
          initializationError = error ?? null;
        }
        const requestedAt = eventVersion;
        const { data: sessionData, error } = await client.auth.getSession();
        if (!active || requestedAt !== eventVersion) return;
        if (initialAuthLink.callback) {
          const feedback = resolveAuthCallbackFeedback(
            initialAuthLink,
            Boolean(sessionData.session?.user.email_confirmed_at),
            error ?? initializationError,
          );
          setCallbackFeedback(feedback);
          setCallbackError(feedback === "error" || feedback === "confirmed_no_session" || feedback === "recovery_no_session");
        }
        if (error) {
          setAuthReady(true);
          return;
        }
        handleSession(sessionData.session, 'INITIAL_SESSION');
      } catch (error) {
        if (active) {
          if (initialAuthLink.callback) {
            const feedback = resolveAuthCallbackFeedback(initialAuthLink, Boolean(authenticatedUserIdRef.current), error ?? initializationError);
            setCallbackFeedback(feedback);
            setCallbackError(feedback === "error" || feedback === "confirmed_no_session" || feedback === "recovery_no_session");
          }
          setAuthReady(true);
        }
      } finally {
        if (active) setCallbackReady(true);
      }
    })();

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);



  // Auth session metadata can be cached across reloads. Read the canonical
  // profile once on account entry, with strict owner/version checks.
  useEffect(()=>{
    const client=supabase,id=authenticatedUserId;
    if(!client||!id)return;
    let active=true;
    async function refresh(){
      const version=++profileInitialVersion.current;
      const current=()=>active&&authenticatedUserIdRef.current===id&&profileInitialVersion.current===version;
      try{
        const {data,error}=await client!.auth.getSession();
        if(!current()||error||data.session?.user.id!==id)return;
        const {data:profile,error:profileError}=await accountDataClient(data.session.access_token).from("profiles").select("first_name,email").eq("id",id).maybeSingle();
        if(current()&&!profileError&&profile)setProfileInitial(profileInitialFrom(profile.first_name,profile.email));
      }catch{/* retain the last verified initial */}
    }
    void refresh();
    return ()=>{active=false;};
  },[authenticatedUserId,accountViewVersion]);

  function handleProfileSaved(id:string,firstName:string,email:string){
    if(authenticatedUserIdRef.current!==id)return;
    profileInitialVersion.current++;
    setProfileInitial(profileInitialFrom(firstName,email));
  }

  function navigate(name: Page, returnPath?: string) {
    const path = name === "Sign in" || name === "Create account" || name === "Forgot password" ? authHref(name, returnPath) : ROUTES[name];
    window.history.pushState({}, "", path);
    setPage(name);
    setRecoveryMode(false);
    setCallbackError(false);
    setCallbackFeedback("idle");
    window.scrollTo(0, 0);
  }

  function openAccount() {
    navigate(authenticatedUserId ? "Account" : "Sign in", ROUTES[page]);
  }

  useEffect(() => {
    const onPopState = () => {
      const link = readAuthLink(window.location);
      setPage(link.callback ? "Auth callback" : pageFromPath(window.location.pathname));
      // Never restore a consumed recovery link from browser history.
      setRecoveryMode(false);
      setCallbackError(link.error);
      setCallbackFeedback(link.error ? "error" : link.callback ? "pending" : "idle");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const destination = authReady && callbackReady
    ? postAuthDestination(page, Boolean(authenticatedUserId), recoveryMode, callbackError, window.location.search)
    : null;
  useEffect(() => {
    if (!destination) return;
    window.history.replaceState({}, "", destination);
    setPage(pageFromPath(destination));
    setRecoveryMode(false);
    window.scrollTo(0, 0);
  }, [destination]);

  useEffect(() => {
    const publicPage = isPublicPage(page);
    const policy = legalKindForPage(page);
    const title = publicMarketingMetadata(ROUTES[page],language)?.title ??
      (page==="Withdraw contract" ? withdrawalCopy[language].title : policy ? getLegalDocument(policy,language).title : page === "Overview" ? marketingText(language,"dashboard") : t(page)) + " — Swatchwell";
    document.title = title;
    syncPublicMarketingMetadata(document, ROUTES[page], language);
    document.documentElement.lang = language;
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
    robots.content = publicPage && page!=="Withdraw contract" && (!policy || legalPoliciesPublished()) ? "index,follow" : "noindex,nofollow";
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (publicPage) {
      if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.appendChild(canonical); }
      canonical.href = PRIMARY_SITE_ORIGIN + ROUTES[page];
    } else canonical?.remove();
  }, [page,language,t]);

  // Header/footer language changes are display-only, never account mutations.
  function changeLanguage(next: Language) {
    setLanguage(next);
  }

  useStyleDataRefresh(page==="Overview"&&authReady&&!recoveryMode?authenticatedUserId:null,()=>{setDashboardRefresh(value=>value+1)},dashboardLoading);

  useEffect(() => {
    if (page !== "Overview" || !authReady || recoveryMode) return;
    let active = true;
    const userId = authenticatedUserId;
    if(!userId){setDashboardLoading(false);return;}
    setDashboardLoading(true);
    setDashboardError(false);
    void (async () => {
      try {
        const data = await loadUserStyleData();
        if (!active || authenticatedUserIdRef.current!==userId) return;
        if(data?.userId!==userId)throw new Error("Cloud account unavailable");
        const items = data.wardrobe as DashboardWardrobeItem[];
        setDashboardItems(items);
        setSavedOutfitCount(reconcileSavedOutfits(data.savedOutfits,items,data.colorProfile?.analysis?.season).length);
        setColorProfile(data.colorProfile);
        setDashboardReady(true);
        const photos: Record<string, string> = {};
        await Promise.all(items.slice(0,3).map(async item => {
          try {
            const url = await getWardrobePhotoUrl(userId, item.id, item.imageKey);
            if (url && active) photos[item.id] = url;
          } catch { /* Missing photos do not block the dashboard. */ }
        }));
        if (active&&authenticatedUserIdRef.current===userId) setDashboardPhotos(photos);
      } catch {
        if (active) setDashboardError(true);
      } finally {
        if(active)setDashboardLoading(false);
      }
    })();
    return () => { active = false; };
  }, [page, authReady, recoveryMode, authenticatedUserId, accountViewVersion,dashboardRefresh]);

  const dashboardAvailable=!authenticatedUserId||dashboardReady;

  const season = colorProfile?.analysis.season;

  const wardrobeCount = dashboardItems.length;

  const dashboardColors = colorProfile
    ? getSubSeasonalPalette(colorProfile.analysis.subSeason).colors
    : getAllSeasonalPalettes()
        .flatMap((palette) => palette.colors)
        .filter((color) => color.category === "neutral")
        .filter(
          (color, index, all) =>
            all.findIndex((item) => item.hex === color.hex) === index,
        )
        .slice(0, 6);

  if(page==="Withdraw contract")return <MarketingSite page={page} signedIn={Boolean(authenticatedUserId)} onLanguage={next=>void changeLanguage(next)}><WithdrawalPage accountId={authenticatedUserId}/></MarketingSite>;

  if (!authReady || (page === "Auth callback" && !callbackReady) || destination) {
    return (
      <div className="app-shell">
        <div className="loading-state" role="status">{marketingText(language,"authCheck")}</div>
      </div>
    );
  }

  if (recoveryMode && authenticatedUserId && !callbackError) {
    return <AuthPanel key={"recovery:" + accountViewVersion} mode="update" accountId={authenticatedUserId} onLanguage={changeLanguage} onRecoveryComplete={() => {
      setRecoveryMode(false);
      setCallbackError(false);
      setCallbackFeedback("complete");
      window.history.replaceState({}, "", ROUTES.Overview);
      setPage("Overview");
    }}/>;
  }

  if (isPublicPage(page)) {
    return <MarketingSite page={page} signedIn={Boolean(authenticatedUserId)} onLanguage={changeLanguage}>
      {legalKindForPage(page) && <LegalPage kind={legalKindForPage(page)!}/> }
    </MarketingSite>;
  }

  if (isAuthPage(page)) {
    const mode = page === "Auth callback" ? "callback" : page === "Create account" ? "register" : page === "Forgot password" ? "forgot" : page === "Account" && authenticatedUserId ? "account" : "login";
    return <AuthPanel key={mode + ":" + accountViewVersion} mode={mode} accountId={authenticatedUserId}
      returnPath={returnPathFromSearch(window.location.search)} callbackFeedback={callbackFeedback} onLanguage={changeLanguage}
      onSignOut={() => { window.history.replaceState({}, "", ROUTES.Home); setPage("Home"); }}/>;
  }

  const workspaceNavigation = (
        <nav className="navigation" aria-label={t("MENU")}>
          {navigation.map((item) => (
            <button
              key={item.name}
              aria-current={page === item.name ? "page" : undefined}
              className={`nav-item ${
                activeNav === item.name ? "active" : ""
              }`}
              onClick={() => navigate(item.name)}
              type="button"
            >
              <span className="nav-icon"><Icon name={item.icon}/></span>
              <span className="nav-label">{item.name === "Overview" ? marketingText(language,"dashboard") : t(item.name)}</span>
              {isPremiumFeature(item.name) && !isPremium && premiumAccess !== "checking" ? <span className="nav-lock" aria-label={t("Premium subscription required")} role="img"><Icon name="lock"/></span> : null}
            </button>
          ))}
        </nav>
  );
  const languageControl = <LanguageMenu onChange={changeLanguage}/>;

  return (
    <div className="app-shell" key={page === "Confirm account deletion" ? "deletion-confirmation" : (authenticatedUserId ?? 'signed-out') + ':' + accountViewVersion}>
      <aside className="sidebar">
        <a
          className="brand"
          href="/dashboard"
          onClick={(event) => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate("Overview");
          }}
        >
          <BrandLockup className="brand-logo" language={language}/>
        </a>

        <div className="sidebar-label">{t("MENU")}</div>

        {workspaceNavigation}

        <button className="settings-shortcut" type="button" aria-label={t("Settings")} title={t("Settings")} onClick={() => navigate("Settings")}><Icon name="settings"/></button>

        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="note-eyebrow">{t("YOUR STYLE JOURNEY")}</span>
            <p>{t("Good style starts with knowing your colours.")}</p>

            <button
              type="button"
              onClick={() => navigate("Color analysis")}
            >
              {t("Discover your palette")} <span><Icon name="arrow-up-right"/></span>
            </button>
          </div>

          <button
            className="profile-button"
            onClick={openAccount}
            type="button"
          >
            <span className="avatar">{profileInitial}</span>

            <span className="profile-info">
              <strong>{t("Your profile")}</strong>
              <small>{t("Personal account")}</small>
            </span>

            <span className="profile-menu">···</span>
          </button>



        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <a className="mobile-workspace-brand" href="/dashboard" onClick={event => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate("Overview");
          }}><BrandLockup language={language} compactOnMobile/></a>
          <div className="topbar-right">
            <div className="desktop-workspace-tools">
              {languageControl}
              <a className="dashboard-website" href="/">{marketingText(language,"website")} <Icon name="arrow-up-right"/></a>
            </div>
            <button className={authenticatedUserId ? "top-avatar" : "dashboard-sign-in"} onClick={openAccount} type="button" aria-label={authenticatedUserId ? t("Open profile") : t("Sign in")}>
              {authenticatedUserId ? profileInitial : t("Sign in")}
            </button>
            <NavigationDisclosure key={page} className="workspace-disclosure" label={t("MENU")}>
              {workspaceNavigation}
              <div className="workspace-menu-utilities">
                <button className="nav-item" type="button" onClick={() => navigate("Settings")} aria-current={page === "Settings" ? "page" : undefined}><span className="nav-icon"><Icon name="settings"/></span><span className="nav-label">{t("Settings")}</span></button>
                <a className="nav-item" href="/"><span className="nav-icon"><Icon name="arrow-up-right"/></span><span className="nav-label">{marketingText(language,"website")}</span></a>
                <div className="workspace-menu-language"><span>{t("Display language")}</span>{languageControl}</div>
              </div>
            </NavigationDisclosure>
          </div>
        </header>

        {page === "Overview" && (
          <div className="page-content dashboard-page">
            <section className="welcome-section">
              <div>
                <div className="eyebrow">
                  {t("YOUR PERSONAL STYLE EDITION")}
                </div>

                <h1>
                  {t("Discover your")}
                  <br />
                  <em>{t("personal style.")}</em>
                </h1>

                <p className="welcome-copy">
                  {t("A considered wardrobe. Colours that complement.")}
                  {" "}<br className="desktop-break" />
                  {t("A little more intention in everything you wear.")}
                </p>

                <button
                  className="primary-button"
                  onClick={() => navigate("Color analysis")}
                  type="button"
                >
                  {t("Explore your colours")} <span><Icon name="arrow-up-right"/></span>
                </button>
              </div>

              <figure className="hero-art editorial-figure">
                <img className="editorial-image" src="/style-editorial.jpg" width="1200" height="1200" alt="" fetchPriority="high" decoding="async"/>
                <figcaption className="editorial-caption">
                  <div><span>{t("THE ART OF")}</span><strong>{t("PERSONAL STYLE")}</strong></div>
                  <span>{t("A MORE CONSIDERED WAY TO DRESS")}</span>
                </figcaption>
              </figure>
            </section>

            {dashboardAvailable&&<DashboardStart signedIn={Boolean(authenticatedUserId)} wardrobeReady={wardrobeCount > 0} colourReady={Boolean(season)} outfitReady={savedOutfitCount > 0} navigate={navigate}/>}
            {authenticatedUserId&&dashboardError&&<div className="dashboard-sync-status" role="status"><span>{t("Your personal style data could not be loaded. Please refresh.")}</span><button type="button" className="text-link" onClick={()=>setDashboardRefresh(value=>value+1)} disabled={dashboardLoading}>{t("Refresh wardrobe")} <Icon name="refresh"/></button></div>}
            <section className="stats-grid">
              <div className="stat-card">
                <span className="stat-label">{t("WARDROBE PIECES")}</span>

                <strong>
                  {dashboardAvailable?String(wardrobeCount).padStart(2, "0"):"—"}
                </strong>

                <span className="stat-foot">
                  {t("Your personal collection")}
                </span>
              </div>

              <div className="stat-card">
                <span className="stat-label">
                  {t("YOUR COLOUR PROFILE")}
                </span>

                {!dashboardAvailable ? <strong className="stat-pending">—</strong> : season ? (
                  <>
                    <strong className="stat-pending">
                      {t(getSeasonLabel(season))}
                    </strong>

                    <span className="stat-foot">
                      {t("Your seasonal colour profile")}
                    </span>
                  </>
                ) : (
                  <>
                    <strong className="stat-pending">
                      {t("Not yet defined")}
                    </strong>

                    <span className="stat-foot">
                      {t("Discover your personal palette")}
                    </span>
                  </>
                )}
              </div>

              <div className="stat-card">
                <span className="stat-label">{t("SAVED OUTFITS")}</span>

                <strong>
                  {dashboardAvailable?String(savedOutfitCount).padStart(2, "0"):"—"}
                </strong>

                <span className="stat-foot">
                  {t("Looks worth keeping")}
                </span>
              </div>
            </section>

            <section className="section-block">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">
                    {t("A GOOD PLACE TO START")}
                  </div>

                  <h2>{t("Your style essentials")}</h2>
                </div>

                <button
                  className="text-link"
                  onClick={() => navigate("My wardrobe")}
                  type="button"
                >
                  {t("View wardrobe")} <span><Icon name="arrow-up-right"/></span>
                </button>
              </div>

              <div className="wardrobe-grid">
                {!dashboardAvailable ? <div className="wardrobe-empty" role="status">{t(dashboardError?"Your wardrobe could not be loaded. Please refresh the page.":"Preparing your collection...")}</div> : dashboardItems.length > 0 ? (
                  dashboardItems.slice(0, 3).map((item, index) => (
                    <article
                      className="wardrobe-card"
                      key={item.id}
                    >
                      <div className={`item-visual item-${index + 1}`}>
                        {dashboardPhotos[item.id] ? (
                          <img
                            src={dashboardPhotos[item.id]}
                            alt=""
                            className="dashboard-garment-photo"
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <GarmentSilhouette category={item.category} color={item.color}/>
                        )}

                        <span className="item-label">
                          {translateCategory(item.category, t).toUpperCase()}
                        </span>
                      </div>

                      <div className="item-details">
                        <div>
                          <strong>{item.name}</strong>
                          <span>{translateCategory(item.category, t)}</span>
                        </div>

                        <div
                          aria-label={t("Garment colours")}
                          style={{
                            display: "flex",
                            gap: "5px",
                            alignItems: "center",
                          }}
                        >
                          {[item.color, ...(item.extraColors ?? [])].map(
                            (color, index) => (
                              <span
                                key={`${item.id}-color-${index}`}
                                title={color}
                                style={{
                                  width: "11px",
                                  height: "11px",
                                  flexShrink: 0,
                                  borderRadius: "50%",
                                  backgroundColor: color,
                                  border: "1px solid rgba(0,0,0,0.12)",
                                }}
                              />
                            ),
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="wardrobe-empty">
                    <h2>{t("Your collection starts here.")}</h2>

                    <p>
                      {t("Add your first clothing piece to see it on your dashboard.")}
                    </p>

                    <button
                      className="text-link"
                      onClick={() => navigate("My wardrobe")}
                      type="button"
                    >
                      {t("Add your first piece")} <span><Icon name="arrow-up-right"/></span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section className="section-block palette-section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">
                    {season
                      ? t("YOUR PERSONAL COLOURS")
                      : t("COLOUR INSPIRATION")}
                  </div>

                  <h2>
                    {season
                      ? `${t("Your")} ${t(getSeasonLabel(season))} ${t("palette")}`
                      : t("A timeless palette")}
                  </h2>
                </div>

                <button
                  className="text-link"
                  onClick={() => navigate("Color analysis")}
                  type="button"
                >
                  {season
                    ? t("View full palette")
                    : t("Discover your palette")}
                  <span> <Icon name="arrow-up-right"/></span>
                </button>
              </div>

              <div className="palette-strip">
                {dashboardColors.map((color) => (
                  <div className="palette-color" key={color.hex}>
                    <div
                      className="palette-swatch"
                      style={{ backgroundColor: color.hex }}
                    />

                    <span>{t(color.name)}</span>
                    <small>{color.hex}</small>
                  </div>
                ))}
              </div>

              <p className="disclaimer">
                {season
                  ? t("Your seasonal palette is a styling guide to inspire your wardrobe.")
                  : t("A selection of neutral colours from the Swatchwell seasonal palettes. Complete your colour analysis to discover your personal selection.")}
              </p>
            </section>
          </div>
        )}

        {page !== "Overview" && <RouteContent key={page + ":" + accountViewVersion} language={language}>
        {page === "My wardrobe" && <Wardrobe accountId={authenticatedUserId} />}
        {page === "Outfits" && <OutfitGenerator isPremium={isPremium} accountId={authenticatedUserId} />}
        {isPremiumFeature(page) && (
          <PremiumFeatureGate key={page + ":" + premiumAccess + ":" + accountViewVersion} feature={page} access={premiumAccess} accountId={authenticatedUserId} onSignIn={openAccount} onRetry={refreshPremiumAccess}>
            {page === "Outfit history" && <OutfitHistory isPremium={isPremium} onSignIn={openAccount} accountId={authenticatedUserId} />}
            {page === "Travel capsule" && authenticatedUserId && <TravelCapsule accountId={authenticatedUserId} />}
            {page === "Shopping check" && authenticatedUserId && <ShoppingCheck accountId={authenticatedUserId} />}
            {page === "Style profiles" && authenticatedUserId && <StyleProfilesPage accountId={authenticatedUserId} />}
            {page === "Wardrobe insights" && <WardrobeInsights isPremium={isPremium} onSignIn={openAccount} accountId={authenticatedUserId} />}
            {page === "Weekly planner" && <WeeklyPlanner isPremium={isPremium} accountId={authenticatedUserId} onSignIn={openAccount} onOpenWardrobe={() => navigate("My wardrobe")} />}
            {page === "Colour combinations" && <ColorCombinations />}
          </PremiumFeatureGate>
        )}
        {page === "Color analysis" && <ColorProfile accountId={authenticatedUserId} />}
        {page === "Settings" && <SettingsPage accountId={authenticatedUserId} onProfileSaved={handleProfileSaved} /> }
        {page === "Confirm account deletion" && <SettingsPage confirmDeletion /> }
        </RouteContent>}


        <footer className="footer">
          <span>
            SWATCHWELL<span className="brand-period">.</span>
          </span>

          <nav className="footer-links" aria-label="Legal">
            <WithdrawalLink/>
            <PrivacySettingsLink/>
            {LEGAL_LINKS.map(link=><button type="button" key={link.kind} onClick={()=>navigate(link.page)}>{getLegalDocument(link.kind,language).title}</button>)}
          </nav>
          <span>© {new Date().getFullYear()} SWATCHWELL</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
