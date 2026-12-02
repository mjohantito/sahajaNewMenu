// All deployment-specific configuration comes from environment variables (.env.local for
// development, Vercel project settings for production). See .env.example.
// Only VITE_* variables reach the browser; never put a secret key in one (vite.config.ts
// refuses to build if it looks like one).

const env = import.meta.env

/** e.g. https://abcd1234.supabase.co (no trailing slash). Empty = no online menu. */
export const SUPABASE_URL = String(env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
/** Publishable (anon) key: safe in the browser, row-level security limits what it can do. */
export const SUPABASE_PUBLISHABLE_KEY = String(env.VITE_SUPABASE_PUBLISHABLE_KEY || '')
/** Storage bucket for menu photos (created by supabase/migrations). */
export const IMAGE_BUCKET = 'menu-images'

export const supabaseConfigured = !!(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY)

/** Public URL prefix for photos in the bucket; menu data stores paths relative to it. */
export const storagePublicBase = (url = SUPABASE_URL) => `${url}/storage/v1/object/public/${IMAGE_BUCKET}/`
