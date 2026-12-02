import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { storagePublicBase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from '../config.ts'

let client: SupabaseClient | null = null

/** The admin's Supabase client: the session is kept in localStorage until "Keluar". */
export function supabase(): SupabaseClient {
  if (!client)
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'kb-admin-auth' },
    })
  return client
}

export { supabaseConfigured }

/** Public URL of a relative photo path in the bucket. */
export const photoUrl = (path: string) => (path ? storagePublicBase() + path.replace(/^\//, '') : '')
