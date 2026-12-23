// POST /api/seraphmedia?k=<SERAPHMEDIA_WEBHOOK_KEY> — Seraphmedia webhooks (goes live / ends / replay ready).
// Seraphmedia hasn't published its message format, so for now every message is saved as it arrives
// (table seraph_webhooks) and the broadcast title, if the message carries one, is saved against the
// current stream (live_peaks.title) — replays and attendance then use the real name. Alerts and replays
// still come from the 2-minute check, so nothing depends on these messages yet.
// The ?k= key (set by the church in Vercel and in the webhook address on Seraphmedia) keeps strangers out.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../lib/server';
import { env } from '../../lib/env';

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
  request.headers.forEach((v, k) => { if (!/cookie|authorization/i.test(k)) headers[k] = v.slice(0, 300); });
  const sb = db();
  if (!sb) return json({ ok: true });
  await sb.from('seraph_webhooks').insert({ event, title, headers, body: raw });
  if (title) {
    // Name the stream that's on now (or just ended) so its replay and attendance record use it.
    const { data: p } = await sb.from('live_peaks').select('started_at').gte('started_at', new Date(Date.now() - 12 * 3600e3).toISOString())
      .order('started_at', { ascending: false }).limit(1).maybeSingle();
    if (p) await sb.from('live_peaks').update({ title }).eq('started_at', p.started_at);
  }
  return json({ ok: true });
};
