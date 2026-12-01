// Wspólne dla Edge Functions: klient z kluczem service_role (tylko serwer) i ochrona sekretem crona.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

/** Funkcje uruchamia tylko harmonogram (pg_cron) z nagłówkiem x-cron-secret; klucz anon nie wystarczy. */
export function guard(req: Request): Response | null {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 });
  return null;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
