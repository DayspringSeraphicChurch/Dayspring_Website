// Rebuild the site (Vercel Deploy Hook) after the media team publishes a discussion guide.
import type { APIRoute } from 'astro';
import { isAdmin, json } from '../../lib/server';
import { env } from '../../lib/env';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, ['live', 'sermons', 'pastors_desk', 'testimonies', 'learning', 'learn_fc', 'learn_dc', 'learn_som']))) return json({ error: 'Please sign in with an account that can do this.' }, 401);
  const hook = env('VERCEL_DEPLOY_HOOK_URL');
  if (!hook) return json({ error: 'VERCEL_DEPLOY_HOOK_URL is not set.' }, 503);
  const r = await fetch(hook, { method: 'POST' });
  return r.ok ? json({ ok: true }) : json({ error: 'Rebuild could not start.' }, 502);
};
