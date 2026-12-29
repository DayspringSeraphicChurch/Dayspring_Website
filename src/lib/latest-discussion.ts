// The newest published sermon discussion, for the homepage card. Server only.
// Newest = the newest message (not the most recently published guide), so publishing guides for
// old messages doesn't push an old message onto the homepage.
import { db } from './server';
import { sermons } from '../data/sermons';
import { discussions, type Discussion } from '../data/discussions';

export interface LatestDiscussion { title: string; who: string; at: string; href: string; summary: string; question?: string; video?: string }

export async function latestDiscussion(): Promise<LatestDiscussion | null> {
  const found: LatestDiscussion[] = [];
  const v = sermons.find((s) => discussions[s.id] && !discussions[s.id].draft);
  if (v) {
    const d = discussions[v.id];
    found.push({ title: v.title, who: v.speaker ?? v.label, at: v.published, href: `/sermon-discussions/${v.slug}/`, summary: d.summary[0], question: d.starter, video: v.id });
  }
  try {
    const sb = db();
    const { data } = sb
      ? await sb.from('audio_messages').select('id,title,performer,posted_at,audio_transcripts!inner(guide,status)')
          .eq('hidden', false).eq('audio_transcripts.status', 'approved').not('audio_transcripts.guide', 'is', null)
          .order('posted_at', { ascending: false }).limit(5).abortSignal(AbortSignal.timeout(4000))
      : { data: null };
    for (const r of (data ?? []) as any[]) {
      const tx = Array.isArray(r.audio_transcripts) ? r.audio_transcripts[0] : r.audio_transcripts;
      const g = tx?.guide as Discussion | undefined;
      if (!g?.summary?.length) continue;
      found.push({ title: String(r.title).replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').trim(), who: r.performer?.trim() || 'Dayspring Seraphic Church', at: r.posted_at, href: `/sermons/message/${r.id}/`, summary: g.summary[0], question: g.starter });
      break;
    }
  } catch {} // the homepage never waits on or fails because of this card
  return found.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
}
