// "Didn't ask for this?" link in password-reset messages: uses up the reset link so nobody can use it,
// signs out any session it created, and alerts the owners. The password stays as it was.
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { db, json } from '../../../lib/server';
import { env } from '../../../lib/env';
import { alertTeam } from '../../../lib/alerts';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const b = await request.json().catch(() => ({}));
  const token = String(b.t ?? '').slice(0, 200);
  const url = env('PUBLIC_SUPABASE_URL'), anon = env('PUBLIC_SUPABASE_ANON_KEY');
  const sb = db();
  if (!token || !url || !anon || !sb) return json({ ok: false, error: 'This link isn’t valid.' }, 400);
  const pub = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await pub.auth.verifyOtp({ type: 'recovery', token_hash: token });
  if (error || !data.session) return json({ ok: true, already: true }); // expired or already used: nothing to block
  await sb.auth.admin.signOut(data.session.access_token, 'global').catch(() => null);
  const email = data.user?.email ?? 'a team member';
  await alertTeam('security', `🛑 Password reset blocked by ${email}\nThey said they didn’t ask for it. The link was cancelled; their password is unchanged.\nIf this keeps happening, someone may be trying to get into this account.`);
  return json({ ok: true });
};
