import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import {createForegroundRefreshGate} from "../../lib/realtime-read-gate";
import { accessFromProfile, resolvePremiumAccess, type PremiumSnapshot } from "./premium-access";

export function usePremiumAccess(authReady: boolean, accountId: string | null, accountVersion: number, route: string) {
  const [snapshot, setSnapshot] = useState<PremiumSnapshot | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const refresh = useCallback(() => {
    setSnapshot(null);
    setRetryVersion(value => value + 1);
  }, []);
  useEffect(() => {
    const client = supabase;
    if (!authReady || !accountId || !client) return;
    let active = true;
    let request = 0;
    async function readProfile() {
      const current = ++request;
      try {
        const { data, error } = await client!.from("profiles").select("role,is_premium").eq("id", accountId!).maybeSingle();
        if (active && current === request) setSnapshot({accountId: accountId!, accountVersion, access: accessFromProfile(data, error)});
      } catch {
        if (active && current === request) setSnapshot({accountId: accountId!, accountVersion, access: "error"});
      }
    }
    void readProfile();
    // Keep permission checks on navigation and actual foreground returns,
    // but do not mistake the browser's initial focus/pageshow for a return.
    const foreground=createForegroundRefreshGate(document.visibilityState==="hidden");
    const onFocus=()=>{if(document.visibilityState!=="hidden"&&foreground.enter())void readProfile();};
    const onBlur=()=>foreground.leave();
    const onVisibility=()=>{if(document.visibilityState==="hidden")foreground.leave();else onFocus();};
    const onPageShow=(event:PageTransitionEvent)=>{if(event.persisted){foreground.enter();void readProfile();}};
    window.addEventListener("focus",onFocus);
    window.addEventListener("blur",onBlur);
    window.addEventListener("pageshow",onPageShow);
    document.addEventListener("visibilitychange",onVisibility);
    return () => {
      active = false;
      request++;
      window.removeEventListener("focus",onFocus);
      window.removeEventListener("blur",onBlur);
      window.removeEventListener("pageshow",onPageShow);
      document.removeEventListener("visibilitychange",onVisibility);
    };
  }, [authReady, accountId, accountVersion, route, retryVersion]);
  const access = accountId && !supabase ? "error" : resolvePremiumAccess(authReady, accountId, accountVersion, snapshot);
  return { access, refresh };
}
