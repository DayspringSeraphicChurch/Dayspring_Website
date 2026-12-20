// Published sermon details from the admin tool (Supabase), read once at build time.
// Publishing in /Jay-of-clay-09/sermon-discussions/ triggers a rebuild, so pages pick changes up within ~1 minute.
import type { Discussion } from './discussions';

export interface SermonMeta { video_id: string; speaker?: string | null; summary?: string | null; discussion?: Discussion | null; transcript?: string | null; show_transcript?: boolean }

async function load(): Promise<Record<string, SermonMeta>> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return {};
  try {
    const r = await fetch(`${url}/rest/v1/sermon_meta?status=eq.published&select=video_id,speaker,summary,discussion,transcript,show_transcript`, {
      headers: { apikey: key }, // works with both the new "publishable" key and the older "anon" key
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return {};
    const rows = (await r.json()) as SermonMeta[];
    return Object.fromEntries(rows.map((m) => [m.video_id, m]));
  } catch {
    return {};
  }
}

export const sermonMeta = await load();
