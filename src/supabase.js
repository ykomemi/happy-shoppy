import { createClient } from '@supabase/supabase-js';

// Opened from a "reset your password" email? Read it before the client
// consumes the link (#...type=recovery, or our own ?reset=1).
export const openedFromRecovery =
  typeof window !== 'undefined' &&
  (/[#&]type=recovery\b/.test(window.location.hash) || new URLSearchParams(window.location.search).has('reset'));

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

// Which sign-in methods are switched on in Supabase (Google, Facebook, X, email)
export async function authProviders() {
  try {
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    });
    const s = await r.json();
    return { ...(s.external || {}), signupDisabled: !!s.disable_signup };
  } catch {
    return null;
  }
}
