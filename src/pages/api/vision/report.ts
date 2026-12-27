// Vision 2030 · "GOING" evangelism report. One outing, one or more souls won.
// Each soul is saved privately; anyone who agreed to follow-up also goes straight into
// Admin → Follow-up as a new convert, and the team gets one Telegram alert per report.
import type { APIRoute } from 'astro';
import { db, json } from '../../../lib/server';
import { alertTeam, waLink } from '../../../lib/alerts';
import { startJourney } from '../../../lib/followup';
import { siteUrl } from '../../../lib/notify';

export const prerender = false;

const recent = new Map<string, number[]>();
const SERVICES: Record<string, string> = { sunday: 'Sunday service', tuesday: 'Tuesday prayer meeting', thursday: 'Thursday Bible Study', other: 'Other' };

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  let b: Record<string, unknown>;
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  if (b.website) return json({ ok: true, saved: 0 }); // bot trap
  const ip = clientAddress || '?';
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (hits.length >= 12) return json({ error: 'Too many reports from here in a short time. Please wait a few minutes.' }, 429);
  recent.set(ip, [...hits, now]);

  const s = (v: unknown, n = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const phone = (v: unknown) => s(v, 30).replace(/[^\d+ ]/g, '');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  const reporter_name = s(b.reporter_name, 80);
  const reporter_phone = phone(b.reporter_phone);
  const outing_date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.outing_date)) ? String(b.outing_date) : '';
  const location = s(b.location, 120);
  const branch = b.branch === 'oke-aro' ? 'oke-aro' : 'laibuga';
  const mode = ['alone', 'partner', 'team'].includes(String(b.mode)) ? String(b.mode) : 'alone';

  // Who they went with: the partner, or the team members separated by commas, each as "Name" or "Name (phone)".
  // Names are asked for on the page; a report without them (a page opened before this was added) is still accepted.
  const team_name = mode === 'team' ? s(b.team_name, 80) : '';
  const person = (name: unknown, tel: unknown) => { const n = s(name, 80), p = phone(tel); return n && p ? `${n} (${p})` : n; };
  const member = (m: unknown) => (m && typeof m === 'object' ? person((m as Record<string, unknown>).name, (m as Record<string, unknown>).phone) : person(m, ''));
  const companions = mode === 'partner' ? person(b.partner_name, b.partner_phone)
    : mode === 'team' && Array.isArray(b.team_members) ? b.team_members.slice(0, 30).map(member).filter(Boolean).join(', ').slice(0, 2500) : ''; // 2500 = the column's limit
  const wentWith = mode === 'partner' ? `with ${companions || 'a partner'}`
    : mode === 'team' ? `with ${team_name ? `team “${team_name}”` : 'a team'}${companions ? `: ${companions.length > 1200 ? `${companions.slice(0, 1200)}…` : companions}` : ''}` : ''; // kept short: Follow-up notes have a length limit

  if (reporter_name.length < 2) return json({ error: 'Enter your full name.' }, 400);
  if (reporter_phone.replace(/\D/g, '').length < 10) return json({ error: 'Enter your phone number.' }, 400);
  if (!outing_date || outing_date > today || outing_date < '2026-01-01') return json({ error: 'Choose the date you went out (not in the future).' }, 400);
  if (location.length < 2) return json({ error: 'Where did you evangelise?' }, 400);

  const raw = Array.isArray(b.souls) ? b.souls.slice(0, 30) : [];
  const souls = raw.map((r) => {
    const x = (r ?? {}) as Record<string, unknown>;
    return {
      convert_name: s(x.name, 80),
      convert_phone: phone(x.phone),
      gender: x.gender === 'male' || x.gender === 'female' ? x.gender : '',
      age_group: ['teenager', 'young_adult', 'adult'].includes(String(x.age_group)) ? String(x.age_group) : '',
      follow_up: x.follow_up === true || x.follow_up === 'yes',
      will_attend: x.will_attend === true || x.will_attend === 'yes',
      service: SERVICES[String(x.service)] ? String(x.service) : '',
    };
  });
  if (!souls.length) return json({ error: 'Add at least one soul.' }, 400);
  for (const [i, x] of souls.entries()) {
    if (!x.gender) return json({ error: `Soul ${i + 1}: choose male or female.` }, 400);
    if (!x.age_group) return json({ error: `Soul ${i + 1}: choose an age group.` }, 400);
  }

  const sb = db();
  if (!sb) return json({ error: 'Reporting isn’t available right now. Please try again later.' }, 500);

  const report_id = crypto.randomUUID();
  let saved = 0, toFollowUp = 0;
  for (const x of souls) {
    // Agreed to follow-up and we can reach them → straight into Follow-up as a new convert.
    let followup_id: number | null = null;
    if (x.follow_up && (x.convert_phone || x.convert_name)) {
      const { data: f } = await sb.from('followup_people').insert({
        first_visit: outing_date,
        branch,
        service: x.service || 'sunday',
        name: x.convert_name || 'Name not given',
        phone: x.convert_phone,
        area: location,
        gender: x.gender,
        age_group: x.age_group.replace('_', ' '),
        invited_by: reporter_name,
        kind: 'new_convert',
        source: 'evangelism',
        consent_wa: true, // they agreed to be followed up
        note: `Won at evangelism (${location}) on ${outing_date} by ${reporter_name} (${reporter_phone})${wentWith ? `, ${wentWith}` : ''}.${x.will_attend ? ` Agreed to attend${x.service ? `: ${SERVICES[x.service]}` : ''}.` : ' Has not agreed to attend yet.'}`,
        status: 'new',
        next_contact: today,
        entered_name: `${reporter_name} (evangelism report)`,
      }).select('id').single();
      if (f?.id) { followup_id = f.id; toFollowUp++; await startJourney(sb, f.id, siteUrl(url.origin)).catch(() => null); }
    }
    const row = { report_id, outing_date, reporter_name, reporter_phone, branch, location, mode, ...x, followup_id };
    let { error } = await sb.from('vision_souls').insert({ ...row, team_name, companions });
    // PGRST204 = the name columns aren't there yet (setup/supabase-vision-companions.sql not run): never lose the soul.
    if (error?.code === 'PGRST204') ({ error } = await sb.from('vision_souls').insert(row));
    if (!error) saved++;
  }
  if (!saved) return json({ error: 'We couldn’t save your report. Please try again.' }, 500);

  const first = souls.find((x) => x.convert_phone);
  const wa = first ? waLink(first.convert_phone) : '';
  await alertTeam('salvation',
    `🔥 ${saved} soul${saved === 1 ? '' : 's'} won — Vision 2030\n\nBy ${reporter_name}${wentWith ? ` (${wentWith})` : ''}\n${location} · ${outing_date}\n\n` +
    souls.map((x, i) => `${i + 1}. ${x.convert_name || 'Name not given'}${x.convert_phone ? ` — ${x.convert_phone}` : ''}${x.follow_up ? ' · follow-up ✓' : ''}${x.will_attend ? ' · will attend' : ''}`).join('\n') +
    (toFollowUp ? `\n\n➡️ ${toFollowUp} added to Follow-up — call them within 24 hours.\n${siteUrl(url.origin)}/Jay-of-clay-09/followup/` : ''),
    wa ? { text: `💬 WhatsApp ${(first?.convert_name || 'the first convert').split(' ')[0]}`, url: wa } : undefined,
  );
  return json({ ok: true, saved, followup: toFollowUp });
};
