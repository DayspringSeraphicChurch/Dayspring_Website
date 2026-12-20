// Records the peak number of people online during each live stream (server only), from the
// Seraphmedia listener count and the website's live-page visitors (who "ping" once a minute).
import type { SupabaseClient } from '@supabase/supabase-js';

export async function recordPeak(sb: SupabaseClient, seraphListeners: number | undefined, title?: string) {
  const { data: s } = await sb.from('live_seen').select('started_at').eq('id', 'stream').maybeSingle();
  if (!s?.started_at) return;
  const since = new Date(Date.now() - 150_000).toISOString(); // pinged in the last 2½ minutes
  const { count } = await sb.from('live_pings').select('device', { count: 'exact', head: true }).gte('seen_at', since);
  const web = count ?? 0, seraph = Math.max(0, seraphListeners ?? 0), total = web + seraph;
  const day = new Date(s.started_at).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  const { data: p, error } = await sb.from('live_peaks').select('*').eq('started_at', s.started_at).maybeSingle();
  if (error) return; // table not set up yet
  const now = new Date().toISOString();
  await sb.from('live_peaks').upsert({
    started_at: s.started_at, day, last_seen: now,
    seraph_peak: Math.max(p?.seraph_peak ?? 0, seraph), web_peak: Math.max(p?.web_peak ?? 0, web),
    total_peak: Math.max(p?.total_peak ?? 0, total), peak_at: total > (p?.total_peak ?? -1) ? now : p?.peak_at,
    ...(title || p?.title ? { title: title || p?.title } : {}),
  });
}
