// Save / remove a browser's "notify me when we're live" subscription.
import type { APIRoute } from 'astro';
import { db, json } from '../../lib/server';

export const prerender = false;

const valid = (s: any) =>
  s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 &&
  typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string' && s.keys.p256dh.length < 200 && s.keys.auth.length < 100;

// A light brake on abuse: at most 10 subscribe/unsubscribe calls per address in 10 minutes (per server instance).
const recent = new Map<string, number[]>();
const tooMany = (ip: string) => {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  recent.set(ip, [...hits, now]);
  return hits.length >= 10;
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (tooMany(clientAddress || request.headers.get('x-forwarded-for') || '?')) return json({ error: 'Too many requests. Please try again later.' }, 429);
  const sb = db();
  if (!sb) return json({ error: 'Notifications are not set up yet.' }, 503);
  const sub = await request.json().catch(() => null);
  if (!valid(sub)) return json({ error: 'Bad subscription' }, 400);
  const { error } = await sb.from('push_subscriptions').upsert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
  return error ? json({ error: 'Could not save' }, 500) : json({ ok: true });
};

export const DELETE: APIRoute = async ({ request }) => {
  const sb = db();
  if (!sb) return json({ ok: true });
  const sub = await request.json().catch(() => null);
  if (typeof sub?.endpoint === 'string') await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  return json({ ok: true });
};
