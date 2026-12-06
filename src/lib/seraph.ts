// Is the church live on Seraphmedia (audio) right now? Uses Seraphmedia's public "who's on air" list.
import { site } from '../data/site';

export async function seraphLive(): Promise<{ live: boolean; listeners?: number; title?: string; since?: string; reachable?: boolean }> {
  try {
    const res = await fetch('https://www.seraphmedia.com.ng/api/live-now', { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } });
    if (!res.ok) return { live: false, reachable: false };
    const { live } = (await res.json()) as { live?: Record<string, unknown>[] };
    // Our channel only (matching the word "Dayspring" anywhere could pick up another church's stream).
    const me = (live ?? []).find((c) => c.slug === site.seraph.slug || c.id === site.seraph.slug || c.channel_slug === site.seraph.slug);
    if (!me) return { live: false, reachable: true };
    const title = [me.broadcast_title, me.title, me.name].find((t) => typeof t === 'string' && t) as string | undefined;
    return { live: true, reachable: true, listeners: typeof me.listeners === 'number' ? me.listeners : undefined, title, since: typeof me.since === 'string' ? me.since : undefined };
  } catch {
    return { live: false, reachable: false };
  }
}
