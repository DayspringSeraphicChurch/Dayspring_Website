// A form made in Admin → Forms is sent here. The answers are checked against the form, saved for
// the forms team (form_responses), and — as the form's settings say — sent as a Telegram alert and
// copied to the Google Sheet and church e-mail through the forms Apps Script (kind "custom").
import type { APIRoute } from 'astro';
import { db, json } from '../../../lib/server';
import { env } from '../../../lib/env';
import { alertTeam, waLink } from '../../../lib/alerts';
import { siteUrl } from '../../../lib/notify';
import { checkAnswers, firstOf, isOpen, phoneKey, takesAnswer, type CmsForm } from '../../../lib/forms';

export const prerender = false;

// A light brake on abuse: at most 8 answers per address in 10 minutes (per server instance).
const recent = new Map<string, number[]>();

export const POST: APIRoute = async ({ params, request, clientAddress, url }) => {
  let body: { answers?: Record<string, unknown>; page?: string; website?: string };
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  if (body.website) return json({ ok: true }); // the hidden bot trap was filled in

  const ip = clientAddress || request.headers.get('x-forwarded-for') || '?';
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (hits.length >= 8) return json({ ok: false, error: 'Too many answers from here just now. Please try again in a few minutes.' }, 429);
  recent.set(ip, [...hits, now]);

  const sb = db();
  if (!sb) return json({ ok: false, error: 'Forms aren’t connected yet.' }, 503);
  const { data: form } = await sb.from('forms').select('*').eq('slug', String(params.slug ?? '')).maybeSingle<CmsForm>();
  if (!form || !form.published) return json({ ok: false, error: 'This form isn’t available.' }, 404);
  const settings = form.settings ?? {};
  let count = 0;
  if (settings.max_responses) {
    const { count: c } = await sb.from('form_responses').select('id', { count: 'exact', head: true }).eq('form_id', form.id);
    count = c ?? 0;
  }
  if (!isOpen(form, count)) return json({ ok: false, error: 'This form is closed.' }, 410);

  const { data, errors } = checkAnswers(form, body.answers ?? {});
  if (Object.keys(errors).length) return json({ ok: false, error: 'Please check the highlighted answers.', errors }, 422);

  const name = firstOf(form, data, 'name');
  const phone = firstOf(form, data, 'phone');
  const email = firstOf(form, data, 'email');
  const page = String(body.page ?? '').slice(0, 200);
  // "One answer per person": the same phone number (written any way) can answer once. The database
  // enforces it too (unique form_id + phone_key), so two quick submits can't both get in.
  // Checked by email instead when the form says so (stored as "e:<email>" in the same column).
  const once = settings.one_per_phone === true;
  const byEmail = settings.one_by === 'email';
  const em = email.trim().toLowerCase();
  const key = !once ? '' : byEmail ? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? 'e:' + em : '') : phoneKey(phone);
  if (once && !key) return json({ ok: false, error: byEmail ? 'Please enter your email address.' : 'Please enter your phone number.' }, 422);
  const already = byEmail ? 'This email address has already answered this form. Each person can answer once.' : 'This phone number has already answered this form. Each person can answer once.';
  if (key) {
    const { count: dup } = await sb.from('form_responses').select('id', { count: 'exact', head: true }).eq('form_id', form.id).eq('phone_key', key);
    if (dup) return json({ ok: false, error: already, already: true }, 409);
  }
  const { error } = await sb.from('form_responses').insert({ form_id: form.id, data, name, phone, email, page, ...(key ? { phone_key: key } : {}) });
  if (error?.code === '23505') return json({ ok: false, error: already, already: true }, 409);
  if (error) return json({ ok: false, error: 'Couldn’t save your answers. Please try again.' }, 500);

  // Readable lines for the alert and the copies, in the form's order.
  const asked = form.fields.filter((f) => takesAnswer(f.type));
  const show = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(', ') : v ?? '');
  const lines = asked.map((f) => `${f.label}: ${show(data[f.id]) || '—'}`);
  const site = siteUrl(url.origin);
  const jobs: Promise<unknown>[] = [];

  if (settings.alert !== false) {
    const wa = waLink(phone);
    jobs.push(alertTeam('forms', [`🗒️ ${form.title}${name ? `: ${name}` : ''}`, '', ...lines.map((l) => l.slice(0, 400))].join('\n'),
      wa ? { text: `WhatsApp ${name.split(' ')[0] || 'them'}`, url: wa } : { text: 'Open the answers', url: `${site}/Jay-of-clay-09/forms/#${form.slug}` },
      [form.created_by, ...(form.managers ?? [])].filter((x): x is string => !!x)));
  }

  const script = env('PUBLIC_FORMS_URL');
  if (script && (settings.sheet !== false || settings.email !== false)) {
    const p = new URLSearchParams({
      kind: 'custom',
      form_title: form.title,
      form_slug: form.slug,
      cols: JSON.stringify(asked.map((f) => f.label)),
      vals: JSON.stringify(asked.map((f) => show(data[f.id]))),
      send_sheet: settings.sheet === false ? 'no' : 'yes',
      send_email: settings.email === false ? 'no' : 'yes',
      notify: String(settings.notify ?? ''),
      name, phone, email,
      admin: `${site}/Jay-of-clay-09/forms/#${form.slug}`,
      page,
    });
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 9000);
    jobs.push(fetch(script, { method: 'POST', body: p, signal: ctl.signal }).catch(() => null).finally(() => clearTimeout(t)));
  }
  await Promise.allSettled(jobs);

  return json({ ok: true, message: settings.success || 'Thank you — we’ve received your answers.' });
};
