// POST /api/seraphmedia?k=<SERAPHMEDIA_WEBHOOK_KEY> — Seraphmedia webhooks (goes live / ends / replay ready).
// Seraphmedia hasn't published its message format, so for now every message is saved as it arrives
// (table seraph_webhooks) and the broadcast title, if the message carries one, is saved against the
// current stream (live_peaks.title) — replays and attendance then use the real name. Alerts and replays
// still come from the 2-minute check, so nothing depends on these messages yet.
// The ?k= key (set by the church in Vercel and in the webhook address on Seraphmedia) keeps strangers out.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../lib/server';
import { env } from '../../lib/env';
import { importReplays } from '../../lib/replays';
import { siteUrl } from '../../lib/notify';

export const prerender = false;

/** First string found under a key that looks like a title, anywhere in the message. */
function findTitle(o: unknown, depth = 0): string | undefined {
  if (!o || typeof o !== 'object' || depth > 4) return undefined;
  for (const k of ['broadcast_title', 'title', 'stream_title', 'name']) {
    const v = (o as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.trim() && !/^dayspring seraphic church$/i.test(v.trim())) return v.trim().slice(0, 160);
  }
  for (const v of Object.values(o as Record<string, unknown>)) { const t = findTitle(v, depth + 1); if (t) return t; }
  return undefined;
}

export const POST: APIRoute = async ({ request, url }) => {
  if (!sameSecret(url.searchParams.get('k'), env('SERAPHMEDIA_WEBHOOK_KEY'))) return json({ ok: false }, 401);
  const raw = (await request.text()).slice(0, 20000);
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(raw); } catch { /* keep raw only */ }
  const event = String(body.event ?? body.type ?? body.action ?? '').slice(0, 60) || null;
  const title = findTitle(body) ?? null;
  const headers: Record<string, string> = {};
  // Keep only Seraphmedia's own headers (event, delivery id, signature) plus content type and user agent.
  request.headers.forEach((v, k) => { if (/^x-seraphmedia-|^content-type$|^user-agent$/i.test(k)) headers[k] = v.slice(0, 300); });
  const sb = db();
  if (!sb) return json({ ok: true });
  // Same delivery sent twice (Seraphmedia retries): handle once.
  const delivery = String(body.id ?? request.headers.get('x-seraphmedia-delivery') ?? '');
  if (delivery) {
    const { count } = await sb.from('seraph_webhooks').select('id', { count: 'exact', head: true }).like('body', `%"id": "${delivery.replace(/[%_"]/g, '')}"%`);
    if (count) return json({ ok: true, duplicate: true });
  }
  await sb.from('seraph_webhooks').insert({ event, title, headers, body: raw });
  // Format (seen 23 Dec 2026): { id, event: 'live.started'|'live.ended'|'replay.ready', created_at,
  //   channel: { slug, name, url }, data: { title, started_at, ended_at, broadcast_id, peak_listeners?,
  //   audio_url?, duration?, expires_at?, replays_rss_url? } }
  const data = (body.data ?? {}) as Record<string, unknown>;
  const started = typeof data.started_at === 'string' ? new Date(data.started_at) : null;
  // Seraphmedia's own peak is exact (we only sample every 2 minutes): keep the higher of the two.
  if (event === 'live.ended' && typeof data.peak_listeners === 'number' && started) {
    const { data: p } = await sb.from('live_peaks').select('started_at,seraph_peak,total_peak,attendance_id')
      .gte('started_at', new Date(started.getTime() - 3 * 3600e3).toISOString()).lte('started_at', new Date(started.getTime() + 3 * 3600e3).toISOString())
      .order('started_at').limit(1).maybeSingle();
    if (p && data.peak_listeners > (p.seraph_peak ?? 0)) {
      const total = Math.max(p.total_peak ?? 0, data.peak_listeners);
      await sb.from('live_peaks').update({ seraph_peak: data.peak_listeners, total_peak: total }).eq('started_at', p.started_at);
      // Already filed into Attendance automatically? Raise that record too (never a number Protocol typed).
      if (p.attendance_id) await sb.from('attendance').update({ online: total }).eq('id', p.attendance_id).eq('entered_name', 'Automatic (live stream peak)').lt('online', total);
    }
  }
  // Replay ready: pull it onto the website now instead of waiting for the 2-minute check.
  if (event === 'replay.ready') await importReplays(sb, siteUrl(url.origin)).catch(() => null);
  if (title) {
    // Name the stream that's on now (or just ended) so its replay and attendance record use it.
    const { data: p } = await sb.from('live_peaks').select('started_at').gte('started_at', new Date(Date.now() - 12 * 3600e3).toISOString())
      .order('started_at', { ascending: false }).limit(1).maybeSingle();
    if (p) await sb.from('live_peaks').update({ title }).eq('started_at', p.started_at);
  }
  return json({ ok: true });
};
