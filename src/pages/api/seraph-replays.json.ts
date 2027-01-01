// Our replays on Seraphmedia, and deleting one from there (Admin → Go live; section "live").
//  GET                       → { replays: [{ id, title, started_at, duration, ours: { id, title, hidden, saved } | null }] }
//  POST { id, hide }         → { ok, hidden }  deletes it on Seraphmedia for good (with its chat). hide = also hide
//                              our own copy in the audio library, which can be shown again there.
// "saved" = our copy has its own file (archive.org). Until then it plays from Seraphmedia, so it can't outlive it.
import type { APIRoute } from 'astro';
import { db, isAdmin, json } from '../../lib/server';
import { env } from '../../lib/env';
import { site } from '../../data/site';

export const prerender = false;
const API = `https://www.seraphmedia.com.ng/api/v1/live/${site.seraph.control}/replays`;
const DENIED = { error: 'Please sign in with an account that can do this.' };
const unique = (id: string) => `sm:seraphmedia-replay-${id}`; // as importReplays() names them
type Ours = { id: number; title: string; hidden: boolean; audio_url: string | null; file_unique: string };
const saved = (o: Ours) => !!o.audio_url && !/seraphmedia\.com\.ng/i.test(o.audio_url);

export const GET: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'live'))) return json(DENIED, 401);
  const res = await fetch(API, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  const list = res?.ok ? ((await res.json().catch(() => ({}))) as { data?: Record<string, unknown>[] }).data : null;
  if (!Array.isArray(list)) return json({ error: 'Seraphmedia is not answering. Try again in a minute.' }, 502);
  const { data } = (await db()?.from('audio_messages').select('id,title,hidden,audio_url,file_unique').in('file_unique', list.map((r) => unique(String(r.id))))) ?? { data: [] };
  const ours = new Map(((data ?? []) as Ours[]).map((o) => [o.file_unique, o]));
  return json({ replays: list.map((r) => {
    const o = ours.get(unique(String(r.id)));
    return { id: r.id, title: r.title, started_at: r.started_at, duration: r.duration, ours: o ? { id: o.id, title: o.title, hidden: o.hidden, saved: saved(o) } : null };
  }) });
};

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'live'))) return json(DENIED, 401);
  const key = env('SERAPHMEDIA_CONTROL_KEY'), sb = db();
  if (!key || !sb) return json({ error: 'The Seraphmedia control key has not been added yet.' }, 503);
  const body = await request.json().catch(() => ({}));
  const id = String(body.id ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Unknown replay.' }, 400);
  const { data, error } = await sb.from('audio_messages').select('id,title,hidden,audio_url,file_unique').eq('file_unique', unique(id)).maybeSingle();
  if (error) return json({ error: 'Could not check our own copy, so nothing was deleted. Try again.' }, 502);
  const o = data as Ours | null;
  if (o && !o.hidden && !body.hide && !saved(o)) return json({ error: 'Our audio library still plays this one from Seraphmedia, so it would stop working. Wait until our own copy is made, or hide it here too.' }, 409);
  const res = await fetch(`${API}/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!res?.ok) return json({ error:
    res?.status === 401 || res?.status === 403 ? 'The control key may not delete replays. On Seraphmedia, open Live studio → Your website, replace the control key with deleting replays ticked as well, then put the new key in Vercel as SERAPHMEDIA_CONTROL_KEY and redeploy.'
    : res?.status === 404 ? 'Seraphmedia no longer has that replay.'
    : res?.status === 429 ? 'Too many tries. Wait a minute, then try again.'
    : 'Seraphmedia did not delete it. Try again in a minute.' }, 502);
  let hidden = !!o?.hidden;
  if (o && body.hide && !hidden) hidden = !(await sb.from('audio_messages').update({ hidden: true }).eq('id', o.id)).error;
  return json({ ok: true, hidden, missed: !!(o && body.hide && !hidden) });
};
