import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://gvoysktuuqbiozqblqmi.supabase.co';
const FALLBACK_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_SsZGAqV3sLl3ktOKzF1wnA_usVEnRPP';

function readEnv(key: string): string | undefined {
  const viteEnv = import.meta.env as Record<string, string | undefined> | undefined;
  const fromVite = viteEnv?.[key]?.trim();
  if (fromVite) return fromVite;

  const nodeEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  )?.process?.env;
  const fromNode = nodeEnv?.[key]?.trim();
  if (fromNode) return fromNode;

  return undefined;
}

export const supabaseUrl: string =
  readEnv('NEXT_PUBLIC_SUPABASE_URL') || FALLBACK_SUPABASE_URL;

export const supabasePublishableKey: string =
  readEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
  FALLBACK_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);
