// Helpers for the website's own server functions (Vercel). Never imported by browser code.
import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/** Full-access database client (service key). Server only. */
export function db() {
  const url = env('PUBLIC_SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

/** True when the request carries the sign-in of someone on the media team. */
export async function isAdmin(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const url = env('PUBLIC_SUPABASE_URL');
  const anon = env('PUBLIC_SUPABASE_ANON_KEY');
  if (!token || !url || !anon) return false;
  const sb = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await sb.rpc('is_chat_admin');
  return !error && data === true;
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

/** Constant-time-ish comparison for shared secrets. */
export function sameSecret(a: string | null | undefined, b: string | undefined) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Telegram Bot API call. */
export async function telegram(method: string, body: Record<string, unknown>) {
  const token = env('TELEGRAM_BOT_TOKEN');
  if (!token) return null;
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return res.json() as Promise<{ ok: boolean; result?: any; description?: string }>;
}
