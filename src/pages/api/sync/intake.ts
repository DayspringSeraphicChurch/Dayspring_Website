// Google Forms / Sheets → website. Called by the Apps Script in each spreadsheet:
//  · on every new form answer (one row), and
//  · once, to bring in everything already in the sheet (many rows).
// A person already on the website is never overwritten — the website is the main record.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../../lib/server';
import { env } from '../../../lib/env';
import { firstTimer, application, type SheetRow } from '../../../lib/sync';
import { alertTeam, waLink } from '../../../lib/alerts';
import { siteUrl } from '../../../lib/notify';
import { startJourney } from '../../../lib/followup';

export const prerender = false;

const last10 = (p: string) => p.split(' / ')[0].replace(/\D/g, '').slice(-10);

export const POST: APIRoute = async ({ request }) => {
  let body: { secret?: string; sheet?: string; tab?: string; rows?: SheetRow[] };
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  if (!sameSecret(body.secret, env('SHEETS_SYNC_SECRET'))) return json({ error: 'Wrong or missing secret' }, 401);
  const sb = db();
  if (!sb) return json({ error: 'Website database not configured' }, 500);
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
  const tab = String(body.tab ?? '');

  if (body.sheet === 'firsttimers') {
    const people = rows.map((r) => firstTimer(r, tab)).filter((p): p is NonNullable<ReturnType<typeof firstTimer>> => !!p);
    // Same number twice in one batch: the same person → keep the first; a different name (e.g. family sharing a phone) → keep both.
    const seen = new Map<string, string>();
    const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const batch = people.filter((p) => {
      const prev = seen.get(p.external_id);
      if (prev === undefined) { seen.set(p.external_id, slug(p.name)); return true; }
      if (prev === slug(p.name)) return false;
      p.external_id = `${p.external_id}:${slug(p.name)}`;
      if (seen.has(p.external_id)) return false;
      seen.set(p.external_id, slug(p.name));
      return true;
    });
    if (!batch.length) return json({ ok: true, added: 0, skipped: rows.length });

    // Already on the website? (same key, or same phone number added by hand)
    const { data: existing } = await sb.from('followup_people').select('id, external_id, phone');
    const keys = new Set((existing ?? []).map((e) => e.external_id).filter(Boolean));
    const byPhone = new Map((existing ?? []).filter((e) => !e.external_id && last10(e.phone).length >= 9).map((e) => [last10(e.phone), e.id]));
    let added = 0, linked = 0;
    const fresh = [];
    for (const p of batch) {
      if (keys.has(p.external_id)) continue;
      const hit = byPhone.get(last10(p.phone));
      if (hit) {
        // Someone typed them in by hand: attach the form answers without touching what the team recorded.
        await sb.from('followup_people').update({ external_id: p.external_id, residency: p.residency, occupation: p.occupation, saved_when: p.saved_when, faith_stage: p.faith_stage, heard_via: p.heard_via, membership: p.membership, stood_out: p.stood_out, prayer: p.prayer }).eq('id', hit);
        linked++;
        continue;
      }
      fresh.push({ ...p, entered_name: p.source === 'form' ? 'Google Form' : `Sheet: ${tab}`.slice(0, 60) });
    }
    if (fresh.length) {
      const { error, count } = await sb.from('followup_people').upsert(fresh, { onConflict: 'external_id', ignoreDuplicates: true, count: 'exact' });
      if (error) return json({ error: error.message }, 400);
      added = count ?? fresh.length;
      // New first timers → Telegram alert to whoever chose it (not for a one-off import of old rows),
      // and their follow-up journey starts (tasks to the follow-up heads / new-convert carer).
      if (fresh.length <= 5) {
        const site0 = siteUrl(new URL(request.url).origin);
        const { data: made } = await sb.from('followup_people').select('id').in('external_id', fresh.map((f) => f.external_id));
        for (const m of made ?? []) await startJourney(sb, m.id, site0).catch(() => null);
        const site = siteUrl(new URL(request.url).origin);
        for (const f of fresh) {
          const bits = [f.phone && `Phone: ${f.phone}`, f.residency && `Lives: ${f.residency}`, f.heard_via && `Heard via: ${f.heard_via}`, f.faith_stage && `Faith: ${f.faith_stage}`, f.prayer && `Prayer: ${String(f.prayer).slice(0, 300)}`].filter(Boolean);
          const wa = waLink(f.phone ?? '');
          await alertTeam('firsttimer', `🆕 First timer: ${f.name}\n\n${bits.join('\n')}\n\n➡️ Call or WhatsApp to welcome them.\n${site}/Jay-of-clay-09/followup/`, wa ? { text: `💬 WhatsApp ${String(f.name).split(' ')[0]}`, url: wa } : undefined);
        }
      }
    }
    return json({ ok: true, added, linked, skipped: rows.length - added - linked });
  }

  if (body.sheet === 'foundational') {
    const apps = rows.map(application).filter((a): a is NonNullable<ReturnType<typeof application>> => !!a);
    const seen = new Set<string>();
    const batch = apps.filter((a) => (seen.has(a.external_id) ? false : (seen.add(a.external_id), true)));
    if (!batch.length) return json({ ok: true, added: 0, skipped: rows.length });
    const { error, count } = await sb.from('lms_applications').upsert(batch, { onConflict: 'external_id', ignoreDuplicates: true, count: 'exact' });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, added: count ?? 0, skipped: rows.length - (count ?? 0) });
  }

  return json({ error: 'Unknown sheet' }, 400);
};
