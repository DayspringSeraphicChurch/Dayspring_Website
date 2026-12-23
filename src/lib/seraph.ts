// Is the church live on Seraphmedia (audio) right now? Uses Seraphmedia's public "who's on air" list.
import { site } from '../data/site';

import { env } from './env';

/** Our Seraphmedia stream keys: the main page plus any channel (site.ts, plus SERAPHMEDIA_KEYS in Vercel). */
export function seraphKeys(): string[] {
  const extra = (env('SERAPHMEDIA_KEYS') ?? '').split(',').map((k) => k.trim()).filter(Boolean);
  return [...new Set([...site.seraph.keys, ...extra])];
}

export async function seraphLive(): Promise<{ live: boolean; listeners?: number; title?: string; since?: string; reachable?: boolean; key?: string; stream?: string; page?: string }> {
  try {
    const res = await fetch('https://www.seraphmedia.com.ng/api/live-now', { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } });
    if (!res.ok) return { live: false, reachable: false };
    const { live } = (await res.json()) as { live?: Record<string, unknown>[] };
    // Our channel only (matching the word "Dayspring" anywhere could pick up another church's stream).
    const keys = seraphKeys();
    const ours = (live ?? []).filter((c) => keys.some((k) => c.slug === k || c.id === k || c.channel_slug === k));
    if (!ours.length) return { live: false, reachable: true };
    // If two of our keys are on air at once, listeners add up; the busiest one is what our player plays.
    const n = (c: Record<string, unknown>) => (typeof c.listeners === 'number' ? c.listeners : 0);
    const me = [...ours].sort((a, b) => n(b) - n(a))[0];
    const key = keys.find((k) => me.slug === k || me.id === k || me.channel_slug === k)!;
    const title = [me.broadcast_title, me.title, me.name].find((t) => typeof t === 'string' && t) as string | undefined;
    const counted = ours.some((c) => typeof c.listeners === 'number');
    return { live: true, reachable: true, listeners: counted ? ours.reduce((t, c) => t + n(c), 0) : undefined, title, since: typeof me.since === 'string' ? me.since : undefined,
      key, stream: `https://live.seraphmedia.com.ng/${key}`, page: `https://www.seraphmedia.com.ng/live/c/${key}` };
  } catch {
    return { live: false, reachable: false };
  }
}
