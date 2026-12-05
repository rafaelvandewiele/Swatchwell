import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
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
    // Refresh on navigation and when returning from billing/another tab.
    const onFocus = () => { void readProfile(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);
    return () => {
      active = false;
      request++;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
    };
  }, [authReady, accountId, accountVersion, route, retryVersion]);
  const access = accountId && !supabase ? "error" : resolvePremiumAccess(authReady, accountId, accountVersion, snapshot);
  return { access, refresh };
}
