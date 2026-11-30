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
    highlights: { type: 'ARRAY', description: 'The main points of the sermon, in order.', items: { type: 'OBJECT', properties: { point: S('The point, one sentence.'), detail: S('1–3 sentences explaining it as the preacher did.') }, required: ['point'] } },
    scriptures: LIST('Bible references the preacher read or cited, e.g. "Romans 8:14". Only ones actually used.'),
    starter: S('One easy, personal conversation-starter question for a home cell.'),
    highlightQuestions: LIST('3–5 discussion questions tied to the main points and scriptures.'),
    additionalQuestions: LIST('2–3 application questions for the week ahead.'),
    prayerPrompt: S('One or two sentences inviting people to pray about the message.'),
    prayer: S('A short closing prayer in the first person, ending "In Jesus’ name, Amen."'),
  },
  required: ['summary', 'highlights', 'scriptures', 'highlightQuestions', 'prayer'],
};

const PROMPT = `You are helping the media team of Dayspring Seraphic Church (a Cherubim & Seraphim church in Akure, Nigeria) turn a sermon into a discussion guide for home cells and personal study, in the style of Elevation Church's sermon discussions.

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

export async function draftGuide(opts: { key: string; model: string; youtubeId?: string; start?: number | null; end?: number | null; transcript?: string; title: string }): Promise<Draft> {
  const parts: unknown[] = [];
  if (opts.transcript) {
    parts.push({ text: `${PROMPT}\n\nSermon title: ${opts.title}\n\nTRANSCRIPT (auto-generated, may contain mistakes):\n${opts.transcript.slice(0, 400_000)}` });
  } else {
    const meta: Record<string, unknown> = { fps: 0.2 }; // one frame every 5 s: we only need the words, keeps it inside the free limits
    if (opts.start != null) meta.startOffset = `${opts.start}s`;
    if (opts.end != null) meta.endOffset = `${opts.end}s`;
    parts.push({ fileData: { fileUri: `https://www.youtube.com/watch?v=${opts.youtubeId}` }, videoMetadata: meta });
    parts.push({ text: `${PROMPT}\n\nSermon title: ${opts.title}\nListen to the sermon in this video${opts.start != null ? ' section' : ''} and write the guide.` });
  }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.key },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.4 } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = j?.error?.message ?? `Gemini error ${res.status}`;
    if (res.status === 429) throw new Error('The free Gemini limit was reached. Wait a minute (or until tomorrow) and try again, or use a shorter section.');
    if (res.status === 400 && /token/i.test(msg)) throw new Error('That section is too long for the free limit. Choose just the sermon part (start and end time).');
    throw new Error(msg);
  }
  const text: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  try {
    return JSON.parse(text.replace(/^```json\s*|```$/g, ''));
  } catch {
    throw new Error('The AI reply could not be read. Please try again.');
  }
}
