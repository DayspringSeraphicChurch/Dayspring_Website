// Admin → Forms → "Resend to Sheet & email": sends chosen answers to the forms Apps Script again
// (kind "custom"), e.g. after the script was out of date and the copies went astray. Forms team only.
import type { APIRoute } from 'astro';
import { db, isAdmin, json } from '../../../lib/server';
import { env } from '../../../lib/env';
import { siteUrl } from '../../../lib/notify';
import { firstOf, takesAnswer, type CmsForm } from '../../../lib/forms';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  // Anyone on the team may try; below we check they made this form, it's shared with them, or they have oversight.
  if (!(await isAdmin(request, 'requests'))) return json({ ok: false, error: 'Not allowed' }, 403);
  const all = await isAdmin(request, 'forms');
  let body: { slug?: string; ids?: string[]; email?: boolean };
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  const ids = (body.ids ?? []).map(String).slice(0, 300);
  const script = env('PUBLIC_FORMS_URL');
  const sb = db();
  if (!sb || !script) return json({ ok: false, error: 'The Sheet/email copy isn’t connected.' }, 503);

  const { data: form } = await sb.from('forms').select('*').eq('slug', String(body.slug ?? '')).maybeSingle<CmsForm>();
  if (!form) return json({ ok: false, error: 'Form not found' }, 404);
  if (!all) {
    const { data: { user } } = await sb.auth.getUser((request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
    if (!user || (form.created_by !== user.id && !(form.managers ?? []).includes(user.id))) return json({ ok: false, error: 'Not your form' }, 403);
  }
  const { data: everything } = await sb.from('form_responses').select('id, data, page, created_at').eq('form_id', form.id).order('created_at').limit(5000);
  const settings = form.settings ?? {};
  const asked = form.fields.filter((f) => takesAnswer(f.type));
  const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v));
  const site = siteUrl(url.origin);

  // 1. The Sheet: rewrite the form's tab with every answer (no duplicates, phone numbers kept as text).
  let sheet = 'skipped';
  if (settings.sheet !== false) {
    const stamp = (d: string) => new Date(d).toLocaleString('sv-SE', { timeZone: 'Africa/Lagos' }).slice(0, 16);
    const rowsOut = (everything ?? []).map((r) => {
      const data = r.data as Record<string, string | string[]>;
      return [stamp(r.created_at), ...asked.map((f) => show(data[f.id])), String(r.page ?? '')];
    });
    const res = await fetch(script, { method: 'POST', body: new URLSearchParams({
      kind: 'custom_rebuild', secret: env('SHEETS_SYNC_SECRET') ?? '', form_title: form.title,
      cols: JSON.stringify(asked.map((f) => f.label)), rows: JSON.stringify(rowsOut),
    }) }).catch(() => null);
    const out = res ? await res.json().catch(() => null) : null;
    sheet = out?.ok ? 'ok' : out?.error === 'secret' ? 'secret' : 'failed';
  }

  // 2. Email: only if asked, one email per chosen answer (the Sheet is not touched again).
  const rows = body.email ? (everything ?? []).filter((r) => ids.includes(r.id)) : [];
  let sent = 0;
  for (const r of rows) {
    const data = r.data as Record<string, string | string[]>;
    const p = new URLSearchParams({
      kind: 'custom', form_title: form.title, form_slug: form.slug,
      cols: JSON.stringify(asked.map((f) => f.label)),
      vals: JSON.stringify(asked.map((f) => show(data[f.id]))),
      send_sheet: 'no',
      send_email: settings.email === false ? 'no' : 'yes',
      notify: String(settings.notify ?? ''),
      name: firstOf(form, data, 'name'), phone: firstOf(form, data, 'phone'), email: firstOf(form, data, 'email'),
      admin: `${site}/Jay-of-clay-09/forms/#${form.slug}`,
      page: String(r.page ?? ''),
    });
    const res = await fetch(script, { method: 'POST', body: p }).catch(() => null);
    if (res?.ok) sent++;
  }
  return json({ ok: true, sheet, sheetRows: everything?.length ?? 0, sent, total: rows.length });
};
