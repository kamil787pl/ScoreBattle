// Wspólne dla Edge Functions: klient z kluczem service_role (tylko serwer) i ochrona sekretem crona.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

/** Funkcje uruchamia tylko harmonogram (pg_cron) z nagłówkiem x-cron-secret = sekret 'cron_secret' z Vault; klucz anon nie wystarczy. */
export async function guard(req: Request): Promise<Response | null> {
  const { data } = await admin().rpc('cron_ok', { p_secret: req.headers.get('x-cron-secret') });
  return data === true ? null : new Response('forbidden', { status: 403 });
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
