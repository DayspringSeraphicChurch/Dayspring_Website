// Sorts pasted announcements (text, or photos/PDF of a bulletin) into sections with Gemini.
// Nothing is saved here: the media team checks the draft on the admin page, then publishes it.
import type { APIRoute } from 'astro';
import { isAdmin, json } from '../../../lib/server';
import { geminiJson } from '../../../lib/gemini';
import { arrangePrompt, bulletinSchema, cleanBulletin } from '../../../lib/announcements';
import { docxText } from '../../../lib/exams';

export const prerender = false;
export const config = { maxDuration: 60 };

const OK_MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|text\/plain)$/;

export const POST: APIRoute = async ({ request }) => {
  let body: { text?: string; for_date?: string; files?: { name?: string; mime?: string; data?: string }[] };
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  if (!(await isAdmin(request, 'announcements'))) return json({ error: 'You don’t have access to announcements.' }, 403);

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  const ref = /^\d{4}-\d{2}-\d{2}$/.test(String(body.for_date ?? '')) ? String(body.for_date) : today;
  const weekday = new Date(ref + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  const parts: unknown[] = [];
  let words = '';
  for (const f of (body.files ?? []).slice(0, 6)) {
    const data = String(f.data ?? '');
    const mime = String(f.mime ?? '');
    const name = String(f.name ?? 'file');
    if (!data) continue;
    if (/\.docx$/i.test(name) || mime.includes('wordprocessingml')) {
      try { words += `\n\n${docxText(Buffer.from(data, 'base64'))}`; } catch { return json({ error: `${name} couldn’t be opened. Save it as .docx or PDF and try again.` }, 400); }
    } else if (OK_MIME.test(mime)) {
      parts.push({ inlineData: { mimeType: mime, data } });
    } else {
      return json({ error: `${name}: please use a photo, PDF or Word (.docx) file.` }, 400);
    }
  }
  const text = (String(body.text ?? '') + words).trim().slice(0, 50_000);
  if (!parts.length && !text) return json({ error: 'Paste the announcements (or add a photo) first.' }, 400);
  if (text) parts.push({ text: `The announcements:\n\n${text}` });
  parts.push({ text: arrangePrompt(ref, weekday) });

  const out = await geminiJson<unknown>(parts, bulletinSchema, 55_000);
  if (out && typeof out === 'object' && 'error' in out) return json(out, 502);
  const b = cleanBulletin(out, ref);
  if (!b.sections.length) return json({ error: b.notes || 'The AI couldn’t find any announcements in that. Check the text and try again.' }, 422);
  return json(b);
};
