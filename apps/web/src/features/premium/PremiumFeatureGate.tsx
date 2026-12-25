import { Icon } from "../../components/Icon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";
import { PREMIUM_FEATURES, premiumCheckoutUrl, type PremiumAccess, type PremiumFeature } from "./premium-access";
import "./PremiumFeatureGate.css";
import { NEW_SUBSCRIPTIONS_AVAILABLE,newSubscriptionCopy } from "./new-subscription-availability";

interface Props {
  feature: PremiumFeature;
  access: PremiumAccess;
  accountId: string | null;
  onSignIn: () => void;
  onRetry: () => void;
  children: ReactNode;
}

/** All paid pages render the same locked/loading/error experience.
 * Children are only mounted for the verified current account.
 * App keys this component by feature, account generation and access state.
 */
export default function PremiumFeatureGate({ feature, access, accountId, onSignIn, onRetry, children }: Props) {
  const { t,language } = useI18n();
  const availability=newSubscriptionCopy[language];
  const [busy, setBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState(false);
  const mounted = useRef(false);
  const inFlight = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function subscribe() {
    const client = supabase;
    if (!NEW_SUBSCRIPTIONS_AVAILABLE || access !== "locked" || !accountId || !client || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setCheckoutError(false);
    let redirecting = false;
    try {
      // Bind checkout to the original verified account, including the token
      // used by the Edge Function, rather than a later replacement session.
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      const session = sessionData.session;
      if (sessionError || !session || session.user.id !== accountId || !mounted.current) throw new Error("Session changed");
      const { data: userData, error: userError } = await client.auth.getUser(session.access_token);
      if (userError || !userData.user || userData.user.id !== accountId || !userData.user.email_confirmed_at || !mounted.current) throw new Error("Account changed");
      const { data, error } = await client.functions.invoke("create-checkout-session", {
        body: {},
        headers: { Authorization: "Bearer " + session.access_token },
      });
      const url = premiumCheckoutUrl(data?.url);
      if (error || !url) throw new Error("Checkout unavailable");
      const { data: current, error: currentError } = await client.auth.getSession();
      if (currentError || current.session?.user.id !== accountId || !mounted.current) return;
      window.location.assign(url);
      redirecting = true;
    } catch {
      if (mounted.current) setCheckoutError(true);
    } finally {
      if (!redirecting) {
        inFlight.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  }

  if (access === "allowed" && accountId) return <>{children}</>;
  const checking = access === "checking";
  const failed = access === "error" || (access === "allowed" && !accountId);
  return (
    <div className="page-content premium-feature-page">
      <section className="premium-feature-card" aria-labelledby="premium-feature-title" aria-busy={checking || busy}>
        <span className="premium-feature-lock" aria-hidden="true">
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
          </svg>
        </span>
        <span className="eyebrow">{t("PREMIUM MEMBERSHIP")}</span>
        <h1 id="premium-feature-title">{t("Swatchwell Premium")}</h1>
        <h2>{t(feature)}</h2>
        <p className="premium-feature-description">{t(PREMIUM_FEATURES[feature])}</p>
        {NEW_SUBSCRIPTIONS_AVAILABLE?<strong className="premium-feature-price">{t("€2.99 per month")}</strong>:<><p role="status">{availability.paused}</p><p>{availability.existing}</p></>}
        <div className="premium-feature-action">
          {checking ? <p role="status">{t("Checking your Premium access...")}</p> :
            failed ? <><p role="alert">{t("Your Premium access could not be verified. Please try again.")}</p><button className="primary-button" type="button" onClick={onRetry}>{t("Retry access check")}</button></> :
            access === "signedout" ? <button className="primary-button" type="button" onClick={onSignIn}>{t("Sign in")} <span aria-hidden="true"><Icon name="arrow-right"/></span></button> :
            NEW_SUBSCRIPTIONS_AVAILABLE?<button className="primary-button" type="button" disabled={busy || !accountId || !supabase} onClick={() => void subscribe()}>{busy ? t("Opening secure checkout...") : t("Subscribe to Premium")} <span aria-hidden="true"><Icon name="arrow-right"/></span></button>:<a className="primary-button" href="/wardrobe">{t("My wardrobe")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a>}
          {checkoutError && !checking && !failed && <p className="premium-feature-error" role="alert">{t("Premium checkout could not be started. Please try again.")}</p>}
        </div>
      </section>
    </div>
  );
}
