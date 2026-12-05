import { createClient } from '@supabase/supabase-js'
import { readAuthLink } from './routes'

// Capture only callback flags before the SDK consumes a PKCE code or URL fragment.
// Never retain or log the code, token or error description.
export const initialAuthLink = typeof window === 'undefined'
  ? { callback: false, recovery: false, error: false }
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
