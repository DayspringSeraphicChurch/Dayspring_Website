// Go live / stop from the admin (/Jay-of-clay-09/go-live/), for people with the "live" section.
//  GET                              → { ready, live, title?, channel }   (ready = the control key is set)
//  POST { action: 'start', title }  → { studio_url, expires_at }  a one-time link, good for 15 minutes.
//                                     Nothing is on air until the leader presses Start in it.
//  POST { action: 'stop' }          → { ok }   ends the broadcast for everyone; the replay is still saved.
// Whoever holds studio_url can speak on our channel, so it only ever goes to a signed-in leader.
// Docs: https://www.seraphmedia.com.ng/developers#live-control
import type { APIRoute } from 'astro';
import { isAdmin, json } from '../../lib/server';
import { env } from '../../lib/env';
import { seraphLive } from '../../lib/seraph';
import { site } from '../../data/site';

export const prerender = false;
const channel = site.seraph.control;
const DENIED = { error: 'Please sign in with an account that can do this.' };

export const GET: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'live'))) return json(DENIED, 401);
  const s = await seraphLive();
  return json({ ready: !!env('SERAPHMEDIA_CONTROL_KEY'), live: s.live, title: s.title, channel: s.key, controls: !s.live || s.key === channel });
};

/** Seraphmedia's refusals, in plain words. */
function why(status: number, body: Record<string, unknown>, action: string) {
  const at = typeof body.retry_at === 'string' && !isNaN(Date.parse(body.retry_at))
    ? ` You can go live again at ${new Date(body.retry_at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : '';
  if (status === 401 || status === 403) return 'Seraphmedia did not accept the control key. Check that it is right and allows starting and ending broadcasts.';
  if (status === 409 && action === 'stop') return 'The channel is already off air.';
  if (status === 409 && body.reason === 'on_air') return 'The channel is already on air. Stop that broadcast first, or carry on with it on Seraphmedia.';
  if (status === 409 && body.reason === 'paused') return `Seraphmedia has paused this channel for now.${at}`;
  if (status === 409) return `Today’s live limit on Seraphmedia is used up.${at || ' It starts again at midnight.'}`;
  if (status === 422) return 'Seraphmedia did not accept that title. Try a shorter one.';
  if (status === 429) return 'Too many tries. Wait a minute, then try again.';
  return 'Seraphmedia is not answering properly. Try again, or go live on Seraphmedia itself.';
}

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'live'))) return json(DENIED, 401);
  const key = env('SERAPHMEDIA_CONTROL_KEY');
  if (!key) return json({ error: 'The Seraphmedia control key has not been added yet.' }, 503);
  const body = await request.json().catch(() => ({}));
  const action = body.action;
  if (action !== 'start' && action !== 'stop') return json({ error: 'Unknown action.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
  try {
    const res = await fetch(`https://www.seraphmedia.com.ng/api/v1/live/${channel}/${action === 'start' ? 'start' : 'end'}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, ...(action === 'start' ? { 'Content-Type': 'application/json' } : {}) },
      body: action === 'start' ? JSON.stringify(title ? { title } : {}) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return json({ error: why(res.status, j, action), reason: j.reason }, res.status === 409 ? 409 : 502);
    if (action === 'stop') return json({ ok: true });
    // Only ever frame Seraphmedia itself.
    const studio = String(j.studio_url ?? '');
    if (!studio.startsWith('https://www.seraphmedia.com.ng/')) return json({ error: why(502, {}, action) }, 502);
    return json({ studio_url: studio, expires_at: j.expires_at });
  } catch {
    return json({ error: why(503, {}, action) }, 502);
  }
};
