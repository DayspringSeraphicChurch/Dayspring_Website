// Turns the Pastor's questions (pasted text, a Word file, a PDF or photos) into a structured exam
// with Gemini. Nothing is saved here: the examiner checks the draft on the page, then saves it.
import type { APIRoute } from 'astro';
import { isAdmin, json } from '../../../lib/server';
import { geminiJson } from '../../../lib/gemini';
import { COURSE_SECTION, cleanDraft, docxText, draftSchema, importPrompt } from '../../../lib/exams';

export const prerender = false;
export const config = { maxDuration: 60 };

const NAMES: Record<string, string> = { 'foundational-class': 'Foundational Class', 'discipleship-class': 'Discipleship Class', 'school-of-ministry': 'Dayspring School of Ministry' };
const OK_MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|text\/plain)$/;

export const POST: APIRoute = async ({ request }) => {
  let body: { course?: string; text?: string; files?: { name?: string; mime?: string; data?: string }[] };
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const course = String(body.course ?? '');
  if (!COURSE_SECTION[course]) return json({ error: 'Choose a class.' }, 400);
  if (!(await isAdmin(request, ['learning', COURSE_SECTION[course]]))) return json({ error: 'You don’t look after this class.' }, 403);

  const parts: unknown[] = [];
  let words = '';
  for (const f of (body.files ?? []).slice(0, 8)) {
    const data = String(f.data ?? '');
    const mime = String(f.mime ?? '');
    const name = String(f.name ?? 'file');
    if (!data) continue;
    const buf = Buffer.from(data, 'base64');
    if (/\.docx$/i.test(name) || mime.includes('wordprocessingml')) {
      try { words += `\n\n--- ${name} ---\n${docxText(buf)}`; } catch { return json({ error: `${name} couldn’t be opened. Save it as .docx or PDF and try again.` }, 400); }
    } else if (/\.doc$/i.test(name)) {
      return json({ error: `${name} is an old Word file. Open it in Word and “Save as” .docx or PDF, then upload that.` }, 400);
    } else if (OK_MIME.test(mime)) {
      parts.push({ inlineData: { mimeType: mime, data } });
    } else {
      return json({ error: `${name}: please use a Word (.docx), PDF or photo.` }, 400);
    }
  }
  const text = (String(body.text ?? '') + words).trim().slice(0, 200_000);
  if (!parts.length && !text) return json({ error: 'Paste the questions or choose a file first.' }, 400);
  if (text) parts.push({ text: `The examiner's material:\n\n${text}` });
  parts.push({ text: importPrompt(NAMES[course]) });

  const out = await geminiJson<unknown>(parts, draftSchema, 55_000);
  if (out && typeof out === 'object' && 'error' in out) return json(out, 502);
  const draft = cleanDraft(out);
  if (!draft.questions.length) return json({ error: 'The AI couldn’t find any questions in that. Check the file is readable, or paste the text instead.' }, 422);
  return json(draft);
};
