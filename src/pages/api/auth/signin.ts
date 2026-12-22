// Staff sign-in goes through here so the server can count wrong passwords, lock the account after
// 5 in 15 minutes, keep a sign-in log and send a Telegram alert for a new device. The browser gets
// the normal Supabase session back and carries on (two-step code, if set up, is asked next).
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { db, json } from '../../../lib/server';
import { alertTeam } from '../../../lib/alerts';
import { env } from '../../../lib/env';

export const prerender = false;

const GENERIC = 'Sign-in failed. Check the email and password.';
const LOCKED = 'Too many wrong passwords. This account is locked for 15 minutes. To get in now, tap “Forgot password?” below.';

// Per address: at most 20 tries in 15 minutes (per server instance), whatever the email.
const recent = new Map<string, number[]>();
const tooMany = (ip: string) => {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 900_000);
  recent.set(ip, [...hits, now]);
  return hits.length >= 20;
};

/** A readable device description from the browser's user agent: "Chrome on Android". */
function deviceName(ua: string) {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  const o = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'a device';
  return `${b} on ${o}`;
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const sb = db();
  const url = env('PUBLIC_SUPABASE_URL'), anon = env('PUBLIC_SUPABASE_ANON_KEY');
  if (!sb || !url || !anon) return json({ error: 'Sign-in isn’t set up.' }, 503);
  const ip = (request.headers.get('x-forwarded-for') ?? clientAddress ?? '').split(',')[0].trim();
  if (tooMany(ip || '?')) return json({ error: 'Too many tries from this connection. Please wait 15 minutes.' }, 429);
  const b = await request.json().catch(() => ({}));
  const email = String(b.email ?? '').trim().toLowerCase().slice(0, 200);
  const password = String(b.password ?? '').slice(0, 200);
  const device = String(b.device ?? '').replace(/[^\w-]/g, '').slice(0, 64);
  const ua = (request.headers.get('user-agent') ?? '').slice(0, 300);
  if (!email || !password) return json({ error: GENERIC }, 400);

  const log = (kind: string, user_id: string | null = null) => sb.from('auth_events').insert({ kind, email, user_id, ip, ua, device });
  const { data: locked } = await sb.rpc('signin_locked', { p_email: email });
  if (locked) return json({ error: LOCKED, locked: true }, 423);

  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    await log('fail');
    const { data: nowLocked } = await sb.rpc('signin_locked', { p_email: email });
    if (nowLocked) {
      await log('locked');
      const { data: who } = await sb.from('admin_staff').select('name').eq('email', email).maybeSingle();
      await alertTeam('security', `🔒 Account locked after 5 wrong passwords\n${who?.name ? who.name + ' · ' : ''}${email}\nFrom ${ip || 'unknown address'} · ${deviceName(ua)}\nIt unlocks by itself in 15 minutes.`);
      return json({ error: LOCKED, locked: true }, 423);
    }
    return json({ error: GENERIC }, 401);
  }

  const uid = data.session.user.id;
  // New device for this person? (Students signing in to the portal don't trigger alerts.)
  const { data: staff } = await sb.from('admin_staff').select('name, role').eq('user_id', uid).eq('active', true).maybeSingle();
  if (staff && device) {
    // Only once we know at least one of their devices, so the first sign-in after this went live is quiet.
    const { data: seen } = await sb.from('auth_events').select('device').eq('user_id', uid).eq('kind', 'signin').limit(200);
    if (seen?.length && !seen.some((x) => x.device === device)) {
      await alertTeam('security', `🔐 New device sign-in\n${staff.name || email}${staff.role === 'owner' ? ' (full access)' : ''}\n${deviceName(ua)} · ${ip || 'unknown address'}\nIf this wasn’t them, switch their account off in Team & access and reset their password.`);
    }
  }
  await log('signin', uid);
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
};
