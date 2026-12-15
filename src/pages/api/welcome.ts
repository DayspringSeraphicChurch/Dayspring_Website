// /welcome/ — the first-timer card on the website (replaces the Google Form), and the
// "I've been here before" check-in. New people go straight into Follow-up and start their journey;
// a copy goes to the Google Sheet. Returns the welcome message to show on the thank-you screen.
import type { APIRoute } from 'astro';
import { db, json } from '../../lib/server';
import { env } from '../../lib/env';
import { siteUrl } from '../../lib/notify';
import { alertTeam, waLink } from '../../lib/alerts';
import { loadSettings } from '../../lib/settings';
import { personKey } from '../../lib/sync';
import { startJourney, checkIn, config, type FuPerson } from '../../lib/followup';
import { fill } from '../../lib/journeys';
import { site } from '../../data/site';

export const prerender = false;

const hits = new Map<string, number[]>();
const limited = (ip: string) => {
  const now = Date.now();
  const h = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  hits.set(ip, [...h, now]);
  return h.length >= 12;
};
const last10 = (p: string) => p.replace(/\D/g, '').slice(-10);
const c = (v: unknown, n = 200) => String(v ?? '').trim().slice(0, n);

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  const sb = db();
  if (!sb) return json({ error: 'Not set up yet.' }, 503);
  const ip = (request.headers.get('x-forwarded-for') ?? clientAddress ?? '').split(',')[0].trim() || '?';
  if (limited(ip)) return json({ error: 'Too many tries. Please wait a few minutes.' }, 429);
  const b = await request.json().catch(() => ({}));
  if (b.website) return json({ ok: true }); // honeypot
  const phone = c(b.phone, 30);
  if (last10(phone).length < 10) return json({ error: 'Please type your phone number (e.g. 0803 123 4567).' }, 400);
  await loadSettings();
  const s = siteUrl(url.origin);

  // Find them by phone (any earlier card, Google Form or entry by the team).
  const { data: same } = await sb.from('followup_people').select('*').ilike('phone', `%${last10(phone).slice(-9)}%`).order('created_at').limit(5);
  const known = (same ?? []).find((p) => last10(p.phone) === last10(phone)) as (FuPerson & { visits?: number }) | undefined;

  if (b.mode === 'back') {
    if (!known) return json({ ok: false, unknown: true });
    await checkIn(sb, s, known);
    return json({ ok: true, back: true, name: fill('{name}', known) });
  }

  const name = c(b.name, 120);
  if (!name) return json({ error: 'Please type your name.' }, 400);

  // Decision card (New life in Christ page, or used on a phone during outreach).
  if (b.mode === 'decision') {
    const decision = c(b.decision, 80);
    const accepted = /accepted/i.test(decision);
    if (known) {
      await sb.from('followup_notes').insert({ person_id: known.id, kind: 'note', body: `Decision card again: ${decision}${b.prayer ? ` · Prayer: ${c(b.prayer, 500)}` : ''}`, by_name: 'Website', by_user: null });
      if (accepted && known.kind !== 'new_convert') await sb.from('followup_people').update({ kind: 'new_convert', saved_when: 'Today' }).eq('id', known.id);
    } else {
      const g = /^f/i.test(c(b.gender)) ? 'female' : /^m/i.test(c(b.gender)) ? 'male' : '';
      const { data: m } = await sb.from('followup_people').insert({
        external_id: personKey('ft', phone, name, 'outreach'), source: 'evangelism', entered_name: 'Decision card (website)',
        first_visit: new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }), branch: /oke[\s-]*aro/i.test(c(b.area)) ? 'oke-aro' : 'laibuga', service: 'sunday',
        name, phone, gender: g, area: c(b.area, 120), residency: c(b.residency, 40), occupation: c(b.occupation, 160),
        saved_when: accepted ? 'Today' : '', faith_stage: decision, prayer: c(b.prayer, 1000),
        kind: accepted ? 'new_convert' : 'outreach', consent_wa: true, status: 'new',
        note: /visit/i.test(decision) ? 'Would like to visit the church this Sunday.' : '',
      }).select('id').single();
      if (m?.id) await startJourney(sb, m.id, s).catch(() => null);
    }
    const wa = waLink(phone);
    await alertTeam(accepted ? 'salvation' : 'firsttimer', `${accepted ? '🎉 Gave their life to Christ' : '✝️ Decision card'}: ${name}\n\nPhone: ${phone}${b.area ? `\nLives: ${c(b.area, 120)}` : ''}\nDecision: ${decision}${b.prayer ? `\nPrayer: ${c(b.prayer, 300)}` : ''}\n\n➡️ Call them within 24 hours.\n${s}/Jay-of-clay-09/followup/`, wa ? { text: `💬 WhatsApp ${name.split(' ')[0]}`, url: wa } : undefined).catch(() => 0);
    return json({ ok: true, message: 'Thank you for speaking with us today! We are excited to welcome you into our community. Someone from our team will reach out to you shortly.' });
  }
  const gender = /^f/i.test(c(b.gender)) ? 'female' : /^m/i.test(c(b.gender)) ? 'male' : '';
  const branch = b.branch === 'oke-aro' ? 'oke-aro' : 'laibuga';
  if (known) {
    // Already on our list (e.g. came before but tapped "first time"): count it as coming back.
    await checkIn(sb, s, known);
    return json({ ok: true, back: true, name: fill('{name}', known) });
  }

  const saved = c(b.saved_when, 60);
  const membership = c(b.membership, 20);
  const row = {
    external_id: personKey('ft', phone, name),
    source: 'form',
    entered_name: 'Website welcome card',
    first_visit: new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }),
    branch, service: 'sunday', name, phone, gender,
    area: c(b.area, 120), residency: c(b.residency, 40), occupation: c(b.occupation, 160),
    saved_when: saved, faith_stage: c(b.faith, 160), heard_via: c(b.heard, 120), invited_by: c(b.invited_by, 120),
    membership, wants: /^yes/i.test(membership) ? ['membership'] : [],
    stood_out: c(b.stood_out, 1000), prayer: c(b.prayer, 1000),
    kind: /^today/i.test(saved) ? 'new_convert' : /visit/i.test(c(b.residency)) ? 'visitor' : 'first_timer',
    consent_wa: !!b.consent_wa,
    status: 'new',
  };
  const { data: made, error } = await sb.from('followup_people').insert(row).select('*').single();
  if (error || !made) return json({ error: 'We couldn’t save your card. Please try again, or hand it to an usher.' }, 500);

  await startJourney(sb, made.id, s).catch(() => null);
  const bits = [`Phone: ${phone}`, row.area && `Lives: ${row.area}`, row.residency && `Are: ${row.residency}`, row.heard_via && `Heard via: ${row.heard_via}${row.invited_by ? ` (${row.invited_by})` : ''}`, saved && `Gave life to Christ: ${saved}`, row.prayer && `Prayer: ${row.prayer.slice(0, 300)}`].filter(Boolean);
  const wa = waLink(phone);
  await alertTeam(row.kind === 'new_convert' ? 'salvation' : 'firsttimer', `${row.kind === 'new_convert' ? '🎉 New convert' : '🆕 First timer'}: ${name}${branch === 'oke-aro' ? ' (Oke-Aro)' : ''}\n\n${bits.join('\n')}\n\n➡️ Their follow-up tasks are on Telegram for the follow-up team.\n${s}/Jay-of-clay-09/followup/`, wa ? { text: `💬 WhatsApp ${name.split(' ')[0]}`, url: wa } : undefined).catch(() => 0);

  // A copy for the Google Sheet (documentation), through the forms Apps Script.
  const script = env('PUBLIC_FORMS_URL');
  if (script) {
    const cols = ['Branch', 'Name', 'Phone Number', 'Gender', 'Address (area in Akure)', 'Are You?', 'Occupation / Course / Skill', 'When did you give your life to Christ?', 'Where Are You In Your Faith Journey?', 'How Did You Hear About Us?', 'If You Were Invited, Who Invited You?', 'Would You Like To Become A Member?', 'What Stood Out To You Today?', 'Prayer Request / Questions', 'OK to WhatsApp?'];
    const vals = [branch === 'oke-aro' ? 'Oke-Aro' : 'Laibuga House', name, phone, gender, row.area, row.residency, row.occupation, saved, row.faith_stage, row.heard_via, row.invited_by, membership, row.stood_out, row.prayer, row.consent_wa ? 'Yes' : 'No'];
    await fetch(script, { method: 'POST', body: new URLSearchParams({ kind: 'custom', form_title: 'First Timers (website)', cols: JSON.stringify(cols), vals: JSON.stringify(vals), send_sheet: 'yes', send_email: 'no', name, phone, page: '/welcome/' }) }).catch(() => null);
  }

  const cfg = await config(sb);
  return json({ ok: true, message: fill(cfg.templates.welcome, made as FuPerson, { site: s }), whatsapp: site.contact.whatsapp, telegram: site.socials.telegram });
};
