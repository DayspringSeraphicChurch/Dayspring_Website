// People who may speak without being let in: approved speakers (table stage_speakers; list on Admin → Go live),
// proved by the key from their own link, and leaders signed in with the "live" section (no k).
//  POST { k, action: 'me' }            → { name }   who this link belongs to; 404 when it is off or unknown
//                                                 and keeps the key on their phone (see keep)
//  POST { action: 'join', g, name }    → { k, name }  the group's link (table stage_invite): adds them as an approved speaker
//  POST { k, action: 'let-in', id }    → { ok }     accepts their own request to speak (id from Seraphmedia)
// The phone asks Seraphmedia to speak (scripts/speaker.ts); we only say yes, with the control key, which
// never leaves the server. If we can't, the request simply waits for a leader, like anyone else's.
import type { APIRoute } from 'astro';
import { db, isAdmin, json } from '../../lib/server';
import { env } from '../../lib/env';
import { site } from '../../data/site';

export const prerender = false;

// Their key stays on their phone in a cookie that we set from here: iPhones throw away what a page itself
// saves after 7 days without a visit, and some people speak once a month. 400 days is the longest allowed.
const keep = (k: string) => ({ 'Set-Cookie': `ds-speaker=${k}; Path=/; Max-Age=${k ? 400 * 86400 : 0}; Secure; SameSite=Lax` });

export const POST: APIRoute = async ({ request }) => {
  const sb = db();
  if (!sb) return json({ error: 'busy' }, 503);
  const body = await request.json().catch(() => ({}));
  if (body.action === 'join') {
    const g = String(body.g ?? ''), name = String(body.name ?? '').trim().replace(/\s+/g, ' ');
    if (!/^[0-9a-f]{32}$/.test(g)) return json({ error: 'unknown' }, 404);
    if (name.length < 2 || name.length > 40 || (name.match(/\p{L}/gu)?.length ?? 0) < 2) return json({ error: 'name' }, 400);
    const { data: link, error: bad } = await sb.from('stage_invite').select('id').eq('key', g).eq('active', true).maybeSingle();
    if (bad) return json({ error: 'busy' }, 503);
    if (!link) return json({ error: 'unknown' }, 404);
    // A link that has leaked can't fill the list without end.
    const { count } = await sb.from('stage_speakers').select('id', { count: 'exact', head: true }).eq('by_link', true);
    if ((count ?? 0) >= 150) return json({ error: 'many' }, 409);
    const { data: me, error: no } = await sb.from('stage_speakers').insert({ name, by_link: true }).select('key,name').single();
    if (no || !me) return json({ error: 'busy' }, 503);
    return json({ k: me.key, name: me.name }, 200, keep(me.key));
  }
  const k = String(body.k ?? '');
  const leader = !k && (await isAdmin(request, 'live'));
  if (!leader && !/^[0-9a-f]{32}$/.test(k)) return json({ error: 'unknown' }, 404);
  const { data: who, error } = leader ? { data: { id: 0, name: '' }, error: null }
    : await sb.from('stage_speakers').select('id,name').eq('key', k).eq('active', true).maybeSingle();
  if (error) return json({ error: 'busy' }, 503); // not "unknown": the phone must not forget a good link
  if (!who) return json({ error: 'unknown' }, 404, keep(''));
  if (body.action === 'me') return json({ name: who.name }, 200, leader ? {} : keep(k));
  const id = String(body.id ?? '');
  const key = env('SERAPHMEDIA_CONTROL_KEY');
  if (body.action !== 'let-in' || !/^[\w-]{1,80}$/.test(id)) return json({ error: 'bad' }, 400);
  if (!key) return json({ error: 'key' }, 503);
  let status = 0;
  // The request was made a moment ago, so it may not be there on the first look.
  for (let i = 0; i < 3 && status !== 200; i++) {
    if (i) await new Promise((r) => setTimeout(r, 700));
    const res = await fetch('https://live.seraphmedia.com.ng/stage/host', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: site.seraph.control, action: 'accept', id }),
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    status = res?.ok ? 200 : (res?.status ?? 0);
    if ([401, 403, 423, 429].includes(status)) break;
  }
  if (status !== 200) return json({ error: status === 423 ? 'full' : status === 401 || status === 403 ? 'key' : 'busy' }, 502);
  if (!leader) await sb.from('stage_speakers').update({ last_at: new Date().toISOString() }).eq('id', who.id);
  return json({ ok: true });
};
