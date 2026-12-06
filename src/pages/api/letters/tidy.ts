// Pastor's Desk: correct grammar, spelling and punctuation in a pasted post — nothing else — and
// list every correction so the media team can see (and undo) each one. Uses the website's AI key.
import type { APIRoute } from 'astro';
import { isAdmin, json } from '../../../lib/server';
import { geminiJson } from '../../../lib/gemini';

export const prerender = false;
export const config = { maxDuration: 60 };

const schema = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'The post’s own title if it has one (corrected only for spelling/punctuation); otherwise a short title of at most 8 words using the post’s own key phrase.' },
    scripture: { type: 'STRING', description: 'The main Bible reference of the post, or empty.' },
    excerpt: { type: 'STRING', description: 'The first one or two sentences of the corrected post, unchanged, for the list page.' },
    tags: { type: 'ARRAY', items: { type: 'STRING' }, description: '1–3 one-word topics, e.g. Faith, Prayer, Family, Purpose.' },
    body: { type: 'STRING', description: 'The full post with only grammar, spelling and punctuation corrected, laid out in paragraphs.' },
    changes: {
      type: 'ARRAY',
      description: 'Every correction made, in order. Do not list layout-only changes (line breaks, removed hashtags).',
      items: {
        type: 'OBJECT',
        properties: {
          before: { type: 'STRING', description: 'The exact original words around the error (2–8 words).' },
          after: { type: 'STRING', description: 'The same words, corrected, exactly as they now appear in body.' },
          why: { type: 'STRING', description: 'A few words: spelling, punctuation, capital letter, verb agreement, tense, missing word, apostrophe…' },
        },
        required: ['before', 'after', 'why'],
      },
    },
  },
  required: ['title', 'body', 'changes'],
};

const prompt = (raw: string) => `You are a careful proofreader for Pastor Sam Makanju of Dayspring Seraphic Church (Nigeria). Below is his post, copied from Facebook.

Your ONLY job is to correct grammar, spelling and punctuation. This is his voice — do not edit his writing.

Correct:
- spelling mistakes and typos
- punctuation (missing full stops, commas, question marks, apostrophes, quotation marks, spacing around punctuation)
- capital letters (start of sentences, names, "God", "Jesus", "Holy Spirit", "Lord", book names)
- clear grammar errors: subject–verb agreement, wrong tense in an obvious slip, a missing or doubled small word ("the the")

Never:
- rephrase, reorder, shorten, expand or "improve" any sentence
- change his word choice, style, tone, emphasis, repetition or Nigerian English expressions
- change Bible quotations (keep the exact version and wording he used)
- add or remove ideas, headings, greetings or sign-offs
If you are not sure something is an error, leave it as it is.

Layout (not listed as changes): put each paragraph on its own with a blank line between; keep his line breaks for lists; put a quoted Bible verse on lines starting with "> "; remove trailing hashtags, "see more", @mentions and emoji strings; turn words he wrote in ALL CAPS for emphasis into **bold** in normal case.

Return JSON only.

POST:
${raw}`;

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'pastors_desk'))) return json({ error: 'Sign in with Pastor’s Desk access first.' }, 401);
  let b: { raw?: string };
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const raw = String(b.raw ?? '').trim().slice(0, 60_000);
  if (raw.length < 20) return json({ error: 'Paste the whole post first.' }, 400);
  const out = await geminiJson<Record<string, unknown>>([{ text: prompt(raw) }], schema, 55_000);
  if (!out || typeof out !== 'object' || 'error' in out) return json({ error: (out as { error?: string })?.error ?? 'The AI didn’t answer. Try again.' }, 502);
  const body = String(out.body ?? '').trim();
  // Guard: proofreading keeps nearly every word. If too much changed, say so rather than silently rewriting.
  const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);
  const a = words(raw), z = words(body);
  const set = new Map<string, number>();
  a.forEach((w) => set.set(w, (set.get(w) ?? 0) + 1));
  let kept = 0;
  z.forEach((w) => { const n = set.get(w) ?? 0; if (n) { kept++; set.set(w, n - 1); } });
  const similarity = a.length ? kept / Math.max(a.length, z.length) : 1;
  const changes = (Array.isArray(out.changes) ? out.changes : [])
    .map((c: Record<string, unknown>) => ({ before: String(c.before ?? '').slice(0, 200), after: String(c.after ?? '').slice(0, 200), why: String(c.why ?? '').slice(0, 60) }))
    .filter((c) => c.after && c.before !== c.after && body.includes(c.after))
    .slice(0, 200);
  return json({
    title: String(out.title ?? '').slice(0, 140),
    scripture: String(out.scripture ?? '').slice(0, 80),
    excerpt: String(out.excerpt ?? '').slice(0, 400),
    tags: (Array.isArray(out.tags) ? out.tags : []).map(String).slice(0, 3),
    body,
    changes,
    warning: similarity < 0.9 ? 'The AI changed more than grammar and punctuation. Compare it with the original carefully, or paste again.' : '',
  });
};
