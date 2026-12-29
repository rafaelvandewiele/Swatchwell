import { createClient } from '@supabase/supabase-js'
import { readAuthLink } from './routes'

// Capture callback kind and credential-presence flags before the SDK consumes the URL.
// Never retain or log a code, token or provider error description.
export const initialAuthLink = typeof window === 'undefined'
  ? { callback: false, recovery: false, error: false, hasCode: false }
  : readAuthLink(window.location)

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublishableKey,
)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null

// A short-lived Data API client uses the already verified account token.
// It never consults the browser's mutable session or persists credentials.
export function accountDataClient(token:string){
  if(!isSupabaseConfigured||!token)throw new Error('Account data unavailable.')
  return createClient(supabaseUrl,supabasePublishableKey,{accessToken:async()=>token})
}
