import 'react-native-url-polyfill/auto'

import { nativeSessionStorage } from './native-session-storage'
import { AppState, Platform } from 'react-native'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublishableKey,
)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabasePublishableKey!, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : nativeSessionStorage,
        autoRefreshToken: true,
        persistSession: true,
        // Expo Router's explicit callback route performs the one PKCE exchange.
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh()
    } else {
      supabase.auth.stopAutoRefresh()
    }
  })
}

// Short-lived account data access never reads or persists the mutable native session.
export function nativeAccountDataClient(token:string){
  if(!isSupabaseConfigured||!token)throw new Error('Account data unavailable.');
  return createClient(supabaseUrl!,supabasePublishableKey!,{accessToken:async()=>token});
}
