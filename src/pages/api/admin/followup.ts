// Admin → Follow-up: start someone's journey, or send their due tasks now (e.g. after reassigning).
import type { APIRoute } from 'astro';
import { db, isAdmin, json } from '../../../lib/server';
import { siteUrl } from '../../../lib/notify';
import { startJourney, sendDue } from '../../../lib/followup';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  if (!(await isAdmin(request, 'followup'))) return json({ error: 'Not allowed' }, 403);
  const sb = db();
  if (!sb) return json({ error: 'Not set up' }, 503);
  const b = await request.json().catch(() => ({}));
  const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(Number).filter(Boolean).slice(0, 200);
  const site = siteUrl(url.origin);
  let sent = 0;
  for (const id of ids) {
    if (b.action === 'start') await startJourney(sb, id, site);
    if (b.action === 'notify') sent += await sendDue(sb, site, id);
  }
  return json({ ok: true, sent });
};
