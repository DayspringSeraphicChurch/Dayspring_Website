// POST /api/stage-log.json → look at the stage now and note who is on it (lib/stageLog.ts). Open to all,
// because speakers need no account: it takes nothing from the caller, only from Seraphmedia.
import type { APIRoute } from 'astro';
import { db, json } from '../../lib/server';
import { recordStage } from '../../lib/stageLog';

export const prerender = false;

export const POST: APIRoute = async () => {
  const sb = db();
  if (sb) await recordStage(sb).catch(() => null);
  return json({ ok: true });
};
