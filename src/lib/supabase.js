import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * True when a Supabase project has been wired up through .env.
 * Only the anon (public) key is ever used in the browser — the service
 * role key must never reach frontend code.
 */
export const isSupabaseConfigured = Boolean(
  url && anonKey && String(url).startsWith('http') && String(anonKey).length > 20
);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const IMAGE_BUCKET = 'question-images';
export const PDF_BUCKET = 'question-pdfs';
