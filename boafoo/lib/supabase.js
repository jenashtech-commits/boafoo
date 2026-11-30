import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) console.error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');

// Placeholders let the build finish if variables are missing; the app only works once they are set in Vercel.
export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'placeholder-anon-key');
