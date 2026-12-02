// Is the church live on Seraphmedia (audio) right now? Uses Seraphmedia's public "who's on air" list.
import { site } from '../data/site';

export async function seraphLive(): Promise<{ live: boolean; listeners?: number; title?: string }> {
  try {
    const res = await fetch('https://www.seraphmedia.com.ng/api/live-now', { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } });
    if (!res.ok) return { live: false };
    const { live } = (await res.json()) as { live?: Record<string, unknown>[] };
    const me = (live ?? []).find((c) => c.slug === site.seraph.slug || c.id === site.seraph.slug || /dayspring/i.test(JSON.stringify(c)));
    if (!me) return { live: false };
    const title = [me.broadcast_title, me.title, me.name].find((t) => typeof t === 'string' && t) as string | undefined;
    return { live: true, listeners: typeof me.listeners === 'number' ? me.listeners : undefined, title };
  } catch {
    return { live: false };
  }
}
