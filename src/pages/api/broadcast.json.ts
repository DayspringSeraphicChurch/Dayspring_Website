// Go live / stop from the admin (/Jay-of-clay-09/go-live/), for people with the "live" section.
//  GET                              → { ready, live, title?, listeners?, channel }   (ready = the control key is set)
//  POST { action: 'start', title }  → { studio_url, expires_at }  a one-time link, good for 15 minutes.
//                                     Nothing is on air until the leader presses Start in it.
//  POST { action: 'stop' }          → { ok }   ends the broadcast for everyone; the replay is still saved.
//  POST { action: 'stage' }         → { panel_url, expires_at }  the leaders' panel (let in, mute, move off), good for 12 hours.
// Whoever holds studio_url can speak on our channel, and panel_url runs its stage, so they only ever go to a signed-in leader.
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
  return json({ ready: !!env('SERAPHMEDIA_CONTROL_KEY'), live: s.live, title: s.title, listeners: s.listeners, channel: s.key, controls: !s.live || s.key === channel });
};

/** Seraphmedia's refusals, in plain words. */
function why(status: number, body: Record<string, unknown>, action: string) {
  const at = typeof body.retry_at === 'string' && !isNaN(Date.parse(body.retry_at))
    ? ` You can go live again at ${new Date(body.retry_at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : '';
  if (action === 'stage' && (status === 401 || status === 403)) return 'The control key may not run the stage yet. On Seraphmedia, open Live studio → Your website, replace the control key with “Run the stage” ticked as well, then put the new key in Vercel as SERAPHMEDIA_CONTROL_KEY and redeploy.';
  if (action === 'stage' && (status === 404 || status === 409)) return 'There is no stage right now. People can speak only while the broadcast runs in the studio.';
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
  if (action !== 'start' && action !== 'stop' && action !== 'stage') return json({ error: 'Unknown action.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
  try {
    const url = action === 'stage' ? 'https://live.seraphmedia.com.ng/stage/host' : `https://www.seraphmedia.com.ng/api/v1/live/${channel}/${action === 'start' ? 'start' : 'end'}`;
    const send = { start: title ? { title } : {}, stage: { slug: channel, action: 'panel' }, stop: undefined }[action as 'start' | 'stop' | 'stage'];
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, ...(send ? { 'Content-Type': 'application/json' } : {}) },
      body: send && JSON.stringify(send),
      signal: AbortSignal.timeout(12000),
    });
    const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    // Answers come inside "data". Refusals aren't documented, so look in the usual places.
    const inner = [raw.data, raw.error].find((x) => x && typeof x === 'object') as Record<string, unknown> | undefined;
    const j: Record<string, unknown> = { ...raw, ...inner };
    if (!res.ok) return json({ error: why(res.status, j, action), reason: j.reason }, res.status === 409 ? 409 : 502);
    if (action === 'stop') return json({ ok: true });
    // Only ever frame Seraphmedia itself.
    if (action === 'stage') {
      const panel = String(j.panel_url ?? '');
      if (!panel.startsWith('https://www.seraphmedia.com.ng/embed/')) return json({ error: why(502, {}, action) }, 502);
      return json({ panel_url: panel, expires_at: j.expires_at });
    }
    const studio = String(j.studio_url ?? '');
    if (!studio.startsWith('https://www.seraphmedia.com.ng/')) return json({ error: why(502, {}, action) }, 502);
    return json({ studio_url: studio, expires_at: j.expires_at });
  } catch {
    return json({ error: why(503, {}, action) }, 502);
  }
};
