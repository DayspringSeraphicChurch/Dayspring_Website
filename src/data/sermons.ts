// Sermon library, built from the church YouTube channel.
// At build time we read the channel's public RSS feed (no API key, free). If YouTube
// can't be reached, the saved snapshot keeps the site building. The RSS feed only holds
// the latest 15 uploads, so every build also merges in the snapshot: nothing drops off.
import snapshot from './youtube-snapshot.json';
import { sermonNotes } from './sermon-notes';
import { sermonMeta } from './remote';
import { site } from './site';

export interface Sermon {
  id: string;            // YouTube video ID
  slug: string;
  title: string;         // e.g. "Christ Formation in Us, Pt. 3"
  label: string;         // service or series, e.g. "Victory Service"
  speaker?: string;
  summary?: string;
  /** Full text of the message, when the media team chose to show it. */
  transcript?: string;
  published: string;     // ISO date
  views: number;
  rawTitle: string;
}

interface RawVideo { id: string; title: string; published: string; views: number }

const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${site.youtubeChannelId}`;

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function fetchFeed(): Promise<RawVideo[]> {
  try {
    const res = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
      id: e.match(/<yt:videoId>([^<]+)/)?.[1] ?? '',
      title: decode(e.match(/<title>([^<]*)/)?.[1] ?? ''),
      published: e.match(/<published>([^<]+)/)?.[1] ?? '',
      views: Number(e.match(/views="(\d+)"/)?.[1] ?? 0),
    })).filter((v) => v.id);
  } catch {
    return [];
  }
}

// Words that stay lower-case inside a title (unless first).
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'without']);
const KEEP_UPPER = new Set(['GAP', 'Q&A', 'C&S', 'II', 'III', 'IV']);

function titleCase(s: string) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => {
      if (KEEP_UPPER.has(w.toUpperCase())) return w.toUpperCase();
      if (i > 0 && SMALL.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

/** "VICTORY SERVICE || CHRIST FORMATION IN US PT_3" → { label: 'Victory Service', title: 'Christ Formation in Us, Pt. 3' } */
export function parseTitle(raw: string) {
  const clean = raw.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim();
  // The channel separates parts with "||", "|" or a stand-alone lower-case "l".
  const parts = clean.split(/\s*\|\|?\s*|\s+l\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null; // no separator → a promo clip, not a service
  const label = titleCase(parts[0]);
  let rest = parts.slice(1);
  // "LIFE CLASS || HOW TO BE LED BY GOD" → label "Victory Service · Life Class"
  let sub = '';
  if (rest.length > 1 && rest[0].split(' ').length <= 2 && !/session|^day \d|pt/i.test(rest[0])) {
    sub = titleCase(rest[0]);
    rest = rest.slice(1);
  }
  let title = rest.map(titleCase).join(' — ');
  title = title.replace(/\s*Pt[_.\s]*(\d+)$/i, ', Pt. $1');
  return { label: sub ? `${label} · ${sub}` : label, title };
}

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_—-]+/g, '-').replace(/^-|-$/g, '');

const live = await fetchFeed();
const byId = new Map<string, RawVideo>();
for (const v of [...(snapshot as RawVideo[]), ...live]) byId.set(v.id, { ...byId.get(v.id), ...v });

// The channel sometimes uploads the same session several times (restarted streams).
// Keep one per title: the most-watched, which is almost always the complete one.
const best = new Map<string, RawVideo>();
for (const v of byId.values()) {
  const note = sermonNotes[v.id];
  if (note?.hide) continue;
  const key = v.title.trim().toUpperCase();
  const cur = best.get(key);
  if (!cur || v.views > cur.views) best.set(key, v);
}

const used = new Set<string>();
export const sermons: Sermon[] = [...best.values()]
  .map((v) => {
    const parsed = parseTitle(v.title);
    if (!parsed) return null;
    const meta = sermonMeta[v.id];
    const note = { ...sermonNotes[v.id], ...(meta?.speaker ? { speaker: meta.speaker } : {}), ...(meta?.summary ? { summary: meta.summary } : {}) };
    const title = note.title ?? parsed.title;
    let slug = slugify(title.split(' ').length <= 2 ? `${parsed.label.split(' · ')[0]} ${title}` : title);
    if (used.has(slug)) slug = `${slug}-${v.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)}`;
    used.add(slug);
    return { id: v.id, slug, title, label: parsed.label, speaker: note.speaker, summary: note.summary, transcript: meta?.show_transcript && meta.transcript ? meta.transcript : undefined, published: v.published, views: v.views, rawTitle: v.title } satisfies Sermon;
  })
  .filter((s): s is Sermon => !!s)
  .sort((a, b) => b.published.localeCompare(a.published));

export const fallbackSummary =
  'A message from Dayspring Seraphic Church, a C&S assembly where the undiluted Word of God is shared. We proclaim and teach the full gospel, demonstrating the power of the Spirit to inspire, equip and impact believers for the fulfilment of the Great Commission.';

export const formatSermonDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); // streams are uploaded just after midnight Lagos time; UTC keeps the service day

export const thumbFrame = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
