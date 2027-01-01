// The record of who spoke on the live (table stage_log, shown on Admin → Go live).
// Seraphmedia's stage status is public and only says who is there now, so we look often while someone is:
// every speaker's own page and the Go live page ask for it (/api/stage-log.json), and the 2-minute check too.
import type { SupabaseClient } from '@supabase/supabase-js';
import { site } from '../data/site';

const channel = site.seraph.control;
let last = 0;

export async function recordStage(sb: SupabaseClient) {
  if (Date.now() - last < 4000) return; // several pages ask at once
  last = Date.now();
  const res = await fetch(`https://live.seraphmedia.com.ng/stage/status?slug=${channel}`, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
  if (!res.ok) return;
  const raw = (await res.json()) as Record<string, unknown>;
  const people = (raw.data as Record<string, unknown> | undefined)?.people ?? raw.people;
  if (!Array.isArray(people) || !people.length) return;
  await sb.rpc('stage_seen', { p_channel: channel, p_people: people.map((p) => ({ id: p.id == null ? null : String(p.id), name: p.name, role: p.role, muted: p.muted !== false })) });
}
