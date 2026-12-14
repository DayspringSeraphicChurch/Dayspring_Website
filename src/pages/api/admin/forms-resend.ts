// Admin → Forms → "Resend to Sheet & email": sends chosen answers to the forms Apps Script again
// (kind "custom"), e.g. after the script was out of date and the copies went astray. Forms team only.
import type { APIRoute } from 'astro';
import { db, isAdmin, json } from '../../../lib/server';
import { env } from '../../../lib/env';
import { siteUrl } from '../../../lib/notify';
import { firstOf, takesAnswer, type CmsForm } from '../../../lib/forms';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  if (!(await isAdmin(request, 'forms'))) return json({ ok: false, error: 'Not allowed' }, 403);
  let body: { slug?: string; ids?: string[] };
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  const ids = (body.ids ?? []).map(String).slice(0, 300);
  const script = env('PUBLIC_FORMS_URL');
  const sb = db();
  if (!sb || !script) return json({ ok: false, error: 'The Sheet/email copy isn’t connected.' }, 503);
  if (!ids.length) return json({ ok: false, error: 'Nothing to resend.' }, 400);

  const { data: form } = await sb.from('forms').select('*').eq('slug', String(body.slug ?? '')).maybeSingle<CmsForm>();
  if (!form) return json({ ok: false, error: 'Form not found' }, 404);
  const { data: rows } = await sb.from('form_responses').select('id, data, page, created_at').eq('form_id', form.id).in('id', ids).order('created_at');
  const settings = form.settings ?? {};
  const asked = form.fields.filter((f) => takesAnswer(f.type));
  const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v));
  const site = siteUrl(url.origin);

  let sent = 0;
  for (const r of rows ?? []) {
    const data = r.data as Record<string, string | string[]>;
    const p = new URLSearchParams({
      kind: 'custom', form_title: form.title, form_slug: form.slug,
      cols: JSON.stringify(asked.map((f) => f.label)),
      vals: JSON.stringify(asked.map((f) => show(data[f.id]))),
      send_sheet: settings.sheet === false ? 'no' : 'yes',
      send_email: settings.email === false ? 'no' : 'yes',
      notify: String(settings.notify ?? ''),
      name: firstOf(form, data, 'name'), phone: firstOf(form, data, 'phone'), email: firstOf(form, data, 'email'),
      admin: `${site}/Jay-of-clay-09/forms/#${form.slug}`,
      page: String(r.page ?? ''),
    });
    const res = await fetch(script, { method: 'POST', body: p }).catch(() => null);
    if (res?.ok) sent++;
  }
  return json({ ok: true, sent, total: rows?.length ?? 0 });
};
