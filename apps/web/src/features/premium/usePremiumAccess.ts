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
    // Check access on feature entry, account changes and explicit retry.
    // Keep the last confirmed UI on browser return. Server-side checks on
    // paid reads and writes remain authoritative.
    return () => {
      active = false;
      request++;
    };
  }, [authReady, accountId, accountVersion, route, retryVersion]);
  const access = accountId && !supabase ? "error" : resolvePremiumAccess(authReady, accountId, accountVersion, snapshot);
  return { access, refresh };
}
