// Drafts a sermon discussion guide with Google's Gemini (free tier).
// Runs in the media team's browser with their own free key from aistudio.google.com/apikey,
// so there is no server time limit and nothing to pay for.
import type { Discussion } from '../data/discussions';

export interface Draft extends Discussion { speaker?: string; shortSummary?: string }

const S = (description: string) => ({ type: 'STRING', description });
const LIST = (description: string) => ({ type: 'ARRAY', items: { type: 'STRING' }, description });

const schema = {
  type: 'OBJECT',
  properties: {
    speaker: S('Name and title of the preacher if they are introduced or named, otherwise empty.'),
    shortSummary: S('Two or three sentences describing the sermon, for the sermon web page.'),
    summary: LIST('Sermon summary: 2–4 short paragraphs.'),
    quotes: LIST('Up to 4 memorable lines the preacher actually said, word for word, each under 25 words. Leave out anything you are not sure was said exactly.'),
    highlights: { type: 'ARRAY', description: 'The main points of the sermon, in order.', items: { type: 'OBJECT', properties: { point: S('The point, one sentence.'), detail: S('1–3 sentences explaining it as the preacher did.'), scripture: S('The one Bible reference the preacher read or cited for this point, also listed under scriptures. Empty if there was none.') }, required: ['point'] } },
    scriptures: LIST('Bible references the preacher read or cited, e.g. "Romans 8:14". Only ones actually used.'),
    starter: S('One easy, personal conversation-starter question for a cluster (the church’s small home group).'),
    highlightQuestions: LIST('3–5 discussion questions tied to the main points and scriptures.'),
    additionalQuestions: LIST('2–3 application questions for the week ahead.'),
    prayerPrompt: S('One or two sentences inviting people to pray about the message.'),
    prayer: S('A short closing prayer in the first person, ending "In Jesus’ name, Amen."'),
  },
  required: ['summary', 'highlights', 'scriptures', 'highlightQuestions', 'prayer'],
};

const PROMPT = `You are helping the media team of Dayspring Seraphic Church (a Cherubim & Seraphim church in Akure, Nigeria) turn a sermon into a discussion guide for clusters (the church’s small home groups) and personal study, in the style of Elevation Church's sermon discussions.

Rules:
- Use only what the preacher actually taught. Do not add teaching, stories or scriptures that are not in the sermon.
- Write in clear, warm English. Parts of the sermon may be in Yoruba or Pidgin: understand them and write the guide in English.
- Ignore announcements, offering, songs and greetings; focus on the message.
- Quotes must be the preacher's exact words. If you are not sure of the exact words, leave the quote out.
- Use KJV-style book names for scripture references.
Return JSON only.`;

export function cleanTranscript(raw: string) {
  const lines = raw
    .replace(/^WEBVTT.*$/m, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\d+$/.test(l) && !/-->/.test(l) && !/^(NOTE|Kind:|Language:)/.test(l))
    .map((l) => l.replace(/<[^>]+>/g, '').replace(/\[(Music|Applause|Laughter)\]/gi, '').trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const l of lines) if (out[out.length - 1] !== l) out.push(l); // auto-captions repeat lines
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/** "1:05:30" / "65:30" / "3930" → seconds */
export function toSeconds(t: string) {
  const parts = t.trim().split(':').map(Number);
  if (!t.trim() || parts.some(isNaN)) return null;
  return parts.reduce((a, p) => a * 60 + p, 0);
}

type Source = { youtubeId?: string; start?: number | null; end?: number | null; audio?: { data: string; mime: string } };

function mediaParts(src: Source) {
  if (src.audio) return [{ inlineData: { mimeType: src.audio.mime, data: src.audio.data } }];
  const meta: Record<string, unknown> = { fps: 0.2 }; // one frame every 5 s: we only need the words; keeps it inside the free limits
  if (src.start != null) meta.startOffset = `${src.start}s`;
  if (src.end != null) meta.endOffset = `${src.end}s`;
  return [{ fileData: { fileUri: `https://www.youtube.com/watch?v=${src.youtubeId}` }, videoMetadata: meta }];
}

export async function gemini(key: string, model: string, parts: unknown[], generationConfig: Record<string, unknown>) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = j?.error?.message ?? `Gemini error ${res.status}`;
    if (res.status === 429) throw new Error('The free Gemini limit was reached. Wait a minute (or until tomorrow) and try again, or use a shorter section.');
    if (res.status === 400 && /token/i.test(msg)) throw new Error('That is too long for the free limit. Choose just the sermon part (start and end time).');
    throw new Error(msg);
  }
  const text: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  if (!text) throw new Error('The AI returned nothing. Please try again.');
  return text;
}

const TRANSCRIBE = `Transcribe this sermon from Dayspring Seraphic Church (a Cherubim & Seraphim church in Akure, Nigeria).
- Write down what the preacher says, in order, as clean readable paragraphs.
- Leave out filler sounds (uh, um), stutters and false starts, but do not summarise or change the meaning.
- Where the preacher speaks Yoruba or Pidgin, write it as spoken and add the English meaning in [square brackets].
- When a Bible passage is read, start the paragraph with the reference in bold, e.g. **Romans 8:14**.
- Write [Song] or [Prayer] in place of long singing or congregational prayer instead of transcribing it.
- If a word is unclear, write [unclear].
Return plain text only.`;

/** Full transcript of a sermon (from a YouTube section or an audio file). */
export async function transcribe(opts: { key: string; model: string } & Source) {
  const text = await gemini(opts.key, opts.model, [...mediaParts(opts), { text: TRANSCRIBE }], { temperature: 0.1, maxOutputTokens: 65536 });
  return text.trim();
}

/** Read a File / Blob as base64 (no data: prefix). */
export function toBase64(blob: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] ?? '');
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
}

export async function draftGuide(opts: { key: string; model: string; transcript?: string; title: string } & Source): Promise<Draft> {
  const parts = opts.transcript
    ? [{ text: `${PROMPT}\n\nSermon title: ${opts.title}\n\nTRANSCRIPT (may contain mistakes):\n${opts.transcript.slice(0, 400_000)}` }]
    : [...mediaParts(opts), { text: `${PROMPT}\n\nSermon title: ${opts.title}\nListen to the sermon and write the guide.` }];
  const text = await gemini(opts.key, opts.model, parts, { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.4 });
  try {
    return JSON.parse(text.replace(/^```json\s*|```$/g, ''));
  } catch {
    throw new Error('The AI reply could not be read. Please try again.');
  }
}

/** Turns a pasted Facebook post into a clean letter. Keeps the pastor's words. */
export async function tidyLetter(opts: { key: string; model: string; raw: string }) {
  const schema = {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING', description: 'A short title (max 8 words). Use the post’s own title if it has one.' },
      scripture: { type: 'STRING', description: 'The main Bible reference of the post, or empty.' },
      excerpt: { type: 'STRING', description: 'One or two sentences taken from or faithfully summarising the opening, for the list page.' },
      tags: { type: 'ARRAY', items: { type: 'STRING' }, description: '1–3 one-word topics, e.g. Faith, Prayer, Family, Purpose.' },
      body: { type: 'STRING', description: 'The full post, formatted.' },
    },
    required: ['title', 'body'],
  };
  const prompt = `This is a post written by Pastor Sam Makanju of Dayspring Seraphic Church, copied from Facebook. Prepare it for the church website.
Rules for "body":
- Keep the pastor's own words. Do not rewrite, add or remove ideas. Only fix obvious typos, spacing and punctuation.
- Remove Facebook clutter: hashtags at the end, "see more", emoji strings, @mentions, and repeated sign-offs.
- Separate paragraphs with a blank line. Use "## " for a heading only if the post clearly has sections. Put a quoted Bible verse on lines starting with "> ". Use "- " for lists. Use **bold** only where the post emphasised words (e.g. ALL CAPS).
Return JSON only.

POST:
${opts.raw.slice(0, 60000)}`;
  const text = await gemini(opts.key, opts.model, [{ text: prompt }], { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 });
  return JSON.parse(text.replace(/^```json\s*|```$/g, '')) as { title: string; scripture?: string; excerpt?: string; tags?: string[]; body: string };
}
