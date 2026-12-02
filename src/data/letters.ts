// "From the Pastor's Desk": short letters and writings. Published ones come from the admin page
// (Supabase) at build time. The sample below only shows while there are no real letters yet.
import { autoExcerpt } from '../lib/prose';

export interface Letter {
  slug: string;
  title: string;
  author: string;
  published_on: string; // YYYY-MM-DD
  scripture?: string | null;
  excerpt?: string | null;
  body: string;
  tags: string[];
  facebook_url?: string | null;
  sample?: boolean;
}

async function load(): Promise<Letter[]> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const r = await fetch(`${url}/rest/v1/letters?status=eq.published&select=slug,title,author,published_on,scripture,excerpt,body,tags,facebook_url&order=published_on.desc`, {
      headers: { apikey: key }, // works with both the new "publishable" key and the older "anon" key
      signal: AbortSignal.timeout(8000),
    });
    return r.ok ? ((await r.json()) as Letter[]).map((l) => ({ ...l, excerpt: l.excerpt?.trim() || autoExcerpt(l.body) })) : [];
  } catch {
    return [];
  }
}

const SAMPLE: Letter = {
  slug: 'sample-how-letters-look',
  title: 'Sample: how a letter will look',
  author: 'Dayspring Media',
  published_on: '2026-11-30',
  scripture: 'Habakkuk 2:2',
  excerpt: 'This is a placeholder that shows the layout. Pastor’s first letter will replace it.',
  body: `This page will hold short letters and writings from Pastor Sam Makanju — a word for the week, a short explanation of a topic, or an encouragement for the church.

## How it works

The media team pastes or types each letter in the admin page, gives it a title and a scripture, checks the preview and presses Publish. It appears here about a minute later.

> “Write the vision, and make it plain upon tables, that he may run that readeth it.” — Habakkuk 2:2 (KJV)

- Each letter has its own page that can be shared on WhatsApp, Facebook and Telegram
- Letters can be tagged by topic (faith, prayer, family…) so people can find related ones
- A letter that first appeared on Facebook can link back to the original post`,
  tags: ['Sample'],
  sample: true,
};

const remote = await load();
export const letters: Letter[] = remote.length ? remote : [SAMPLE];

export const formatLetterDate = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
