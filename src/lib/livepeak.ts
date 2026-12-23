// Records the peak number of people online during each live stream (server only), from the
// Seraphmedia listener count and the website's live-page visitors (who "ping" once a minute).
// Confirmed by Seraphmedia (23 Dec 2026): their listener count includes people playing the stream on
// OUR website too (our player connects to their stream). So website visitors who are playing the audio
// do not ping (LiveChat.astro). From 23 Dec 2026 the website number counts ONLY people watching the live
// video with sound on (YouTube player state), not visitors who merely have the page open.
import type { SupabaseClient } from '@supabase/supabase-js';
import { services } from '../data/site';
import { plannedService } from './replays';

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

/** After a stream has ended (no sign of it for 30 minutes), put its peak into Attendance as the
 *  "Online" number for that service at Laibuga House, so Protocol never types it. If Protocol already
 *  entered that service, only an empty Online box is filled; otherwise a record is started for them to
 *  complete (in-person numbers 0 until they do). Each stream is filed once. */
export async function fileOnlineAttendance(sb: SupabaseClient) {
  const { data: peaks, error } = await sb.from('live_peaks').select('started_at,day,total_peak,title').eq('filed', false)
    .lt('last_seen', new Date(Date.now() - 30 * 60e3).toISOString()).order('started_at').limit(5);
  if (error) return; // column not added yet
  for (const p of peaks ?? []) {
    const began = new Date(p.started_at);
    const lagos = new Date(began.getTime() + 3600e3);
    const mins = lagos.getUTCHours() * 60 + lagos.getUTCMinutes();
    const weekly = services.find((s) => {
      const [h, m] = s.start.split(':').map(Number);
      return s.day === lagos.getUTCDay() && mins >= h * 60 + m - 120 && mins <= h * 60 + m + s.durationMins;
    });
    // Name: the Seraphmedia broadcast title (from the webhook) first, then the church calendar.
    const named = weekly ? '' : (p.title || (await plannedService(began).catch(() => null)) || 'Live stream').slice(0, 80);
    const key = { day: p.day, branch: 'laibuga', service: weekly ? weekly.id : 'special', service_name: named };
    const { data: had } = await sb.from('attendance').select('id,online').match(key).maybeSingle();
    let id = had?.id as number | undefined;
    if (had) {
      if (!had.online) await sb.from('attendance').update({ online: p.total_peak }).eq('id', had.id);
    } else {
      const { data: row } = await sb.from('attendance').insert({ ...key, online: p.total_peak, entered_name: 'Automatic (live stream peak)', note: `Online filled automatically: peak ${p.total_peak} (Seraphmedia listeners, incl. our website's audio, + live-video watchers on our website). In-person numbers still to be entered.` }).select('id').single();
      id = row?.id;
    }
    await sb.from('live_peaks').update({ filed: true, attendance_id: id ?? null }).eq('started_at', p.started_at);
  }
}
