// Team & access: owners add people, set what they can open, reset passwords, remove access.
// Runs on the server because creating a sign-in needs the private (service) key.
import type { APIRoute } from 'astro';
import { alertTeam } from '../../../lib/alerts';
import { sendSignInLink, sendAccessNotice } from '../../../lib/welcome';
import { siteUrl } from '../../../lib/notify';
import { db, isAdmin, json } from '../../../lib/server';
import { sections as allSections, branchOptions, alertKinds } from '../../../data/admin';

export const prerender = false;

const SECTION_IDS = new Set(allSections.map((s) => s.id));
const BRANCH_IDS = new Set(branchOptions.map((b) => b.id));
const ALERT_IDS = new Set<string>(alertKinds.map((a) => a.id));
const clean = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);
const list = (v: unknown, ok: Set<string>) => (Array.isArray(v) ? [...new Set(v.map(String).filter((x) => ok.has(x)))] : []);
// Staff passwords: 10–72 characters with at least one letter and one number (the free Supabase plan can't enforce this itself).
const okPassword = (p: string) => p.length >= 10 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);

async function findUserByEmail(sb: NonNullable<ReturnType<typeof db>>, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

export const POST: APIRoute = async ({ request, url }) => {
  if (!(await isAdmin(request))) return json({ error: 'Only people with full access can manage the team.' }, 401);
  const sb = db();
  if (!sb) return json({ error: 'The website is missing its Supabase service key.' }, 500);
  let b: Record<string, unknown>;
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }

  const role = b.role === 'owner' ? 'owner' : 'staff';
  const fields = {
    name: clean(b.name),
    unit: clean(b.unit, 60),
    role,
    sections: role === 'owner' ? [] : list(b.sections, SECTION_IDS),
    branches: list(b.branches, BRANCH_IDS),
    telegram_id: String(b.telegram_id ?? '').replace(/[^0-9-]/g, '').slice(0, 20),
    phone: String(b.phone ?? '').replace(/[^\d+ ]/g, '').trim().slice(0, 30),
    alerts: list(b.alerts, ALERT_IDS),
    // Full access gets every alert; remember only the ones they unticked.
    alerts_muted: role === 'owner' ? [...ALERT_IDS].filter((k) => !list(b.alerts, ALERT_IDS).includes(k)) : [],
  };
  // Before supabase-office-alerts.sql has been run there's no "alerts" column: save the rest.
  const noAlerts = (e: { message?: string } | null) => !!e && /alerts/.test(e.message ?? '');
  const { alerts: _a, alerts_muted: _m, ...withoutAlerts } = fields;
  const site = siteUrl(url.origin);
  const what = (f: { role: string; sections: string[] }) => (f.role === 'owner' ? 'full access' : f.sections.map((id) => allSections.find((x) => x.id === id)?.title ?? id).join(', '));

  switch (b.action) {
    case 'create': {
      const email = clean(b.email, 200).toLowerCase().replace(/^mailto:/, '');
      const password = String(b.password ?? '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email address.' }, 400);
      if (!fields.name) return json({ error: 'Enter the person’s name.' }, 400);
      if (role === 'staff' && !fields.sections.length) return json({ error: 'Tick at least one section they can open.' }, 400);

      if (password && !okPassword(password)) return json({ error: 'The password must be at least 10 characters, with letters and at least one number.' }, 400);
      let userId: string | undefined;
      let existed = false;
      const found = await findUserByEmail(sb, email);
      if (found) {
        // Already has a sign-in (e.g. the church account, or a student): give them access and keep
        // their current password, unless a new one was typed.
        userId = found.id;
        existed = true;
        if (password) await sb.auth.admin.updateUserById(found.id, { password, email_confirm: true, user_metadata: { ...(found.user_metadata ?? {}), must_change_password: true } });
      } else {
        // No password typed: a long random one nobody sees; they choose their own from the link we send.
        const pw = password || crypto.randomUUID() + 'A1';
        const made = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { name: fields.name, must_change_password: true } });
        if (!made.data.user) return json({ error: made.error?.message ?? 'Could not create the account.' }, 400);
        userId = made.data.user.id;
      }
      const { data: { user: me } } = await sb.auth.getUser(request.headers.get('authorization')!.replace(/^Bearer\s+/i, ''));
      let { error } = await sb.from('admin_staff').upsert({ user_id: userId, email, ...fields, active: true, created_by: me?.id ?? null });
      if (noAlerts(error)) ({ error } = await sb.from('admin_staff').upsert({ user_id: userId, email, ...withoutAlerts, active: true, created_by: me?.id ?? null }));
      if (error) return json({ error: error.message }, 400);
      // A brand-new sign-in gets a "choose your password" link by Telegram and email.
      // An existing sign-in (e.g. a student) gets an "you now have access" notice instead (password unchanged),
      // unless a new password was typed, which the person adding them shares themselves.
      const sent = !existed
        ? await sendSignInLink(sb, site, { email, name: fields.name, telegram_id: fields.telegram_id, what: what(fields) })
        : password ? { telegram: false, email: false }
        : await sendAccessNotice(site, { email, name: fields.name, telegram_id: fields.telegram_id, what: what(fields) });
      return json({ ok: true, existed, passwordChanged: (!existed && !!password) || (existed && !!password), sent });
    }
    case 'update': {
      const id = clean(b.user_id, 64);
      let { error } = await sb.from('admin_staff').update({ ...fields, active: b.active !== false }).eq('user_id', id);
      if (noAlerts(error)) ({ error } = await sb.from('admin_staff').update({ ...withoutAlerts, active: b.active !== false }).eq('user_id', id));
      if (error) return json({ error: /full access/.test(error.message) ? 'At least one person must keep full access.' : error.message }, 400);
      return json({ ok: true });
    }
    case 'password': {
      const id = clean(b.user_id, 64);
      const password = String(b.password ?? '');
      if (!okPassword(password)) return json({ error: 'The password must be at least 10 characters, with letters and at least one number.' }, 400);
      const { data: cur } = await sb.auth.admin.getUserById(id);
      const { error } = await sb.auth.admin.updateUserById(id, { password, user_metadata: { ...(cur?.user?.user_metadata ?? {}), must_change_password: true } });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    case 'invite': {
      // "Send sign-in link": a fresh one-time link to choose a password, by Telegram and email.
      const id = clean(b.user_id, 64);
      const { data: p } = await sb.from('admin_staff').select('email, name, telegram_id, role, sections').eq('user_id', id).maybeSingle();
      if (!p) return json({ error: 'Not found' }, 404);
      const sent = await sendSignInLink(sb, site, { email: p.email, name: p.name, telegram_id: p.telegram_id, what: what(p), reset: true });
      if (!sent.telegram && !sent.email) return json({ error: 'Couldn’t send: add their Telegram ID, or check the forms script is updated (it sends the emails).' }, 400);
      return json({ ok: true, sent });
    }
    case 'mfa_reset': {
      // Lost phone: removes their authenticator so they can sign in with the password and set it up again.
      const id = clean(b.user_id, 64);
      const { data: f, error: le } = await sb.auth.admin.mfa.listFactors({ userId: id });
      if (le) return json({ error: le.message }, 400);
      let n = 0;
      for (const x of f?.factors ?? []) { const { error } = await sb.auth.admin.mfa.deleteFactor({ userId: id, id: x.id }); if (!error) n++; }
      const { data: who } = await sb.from('admin_staff').select('name, email').eq('user_id', id).maybeSingle();
      await alertTeam('security', `📱 Two-step sign-in reset for ${who?.name || who?.email || 'a team member'}. They must set it up again on their phone.`);
      return json({ ok: true, removed: n });
    }
    case 'remove': {
      const id = clean(b.user_id, 64);
      // Removes admin access only. The sign-in stays (they may also be a student).
      const { error } = await sb.from('admin_staff').delete().eq('user_id', id);
      if (error) return json({ error: /full access/.test(error.message) ? 'At least one person must keep full access.' : error.message }, 400);
      return json({ ok: true });
    }
  }
  return json({ error: 'Unknown action' }, 400);
};
