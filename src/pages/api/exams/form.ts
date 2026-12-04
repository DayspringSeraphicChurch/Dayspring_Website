// Google Form → website. The Apps Script in the Pastor's Form sends its questions (and the answer
// key, if the Form is a quiz). It lands as a DRAFT exam for the examiner to check and publish.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../../lib/server';
import { env } from '../../../lib/env';
import { COURSE_SECTION, cleanDraft } from '../../../lib/exams';

export const prerender = false;

type Item = { type?: string; title?: string; help?: string; points?: number; choices?: { value?: string; correct?: boolean }[] };

export const POST: APIRoute = async ({ request }) => {
  let body: { secret?: string; course?: string; title?: string; description?: string; formUrl?: string; items?: Item[] };
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  if (!sameSecret(body.secret, env('SHEETS_SYNC_SECRET'))) return json({ error: 'Wrong or missing secret' }, 401);
  const course = String(body.course ?? '');
  if (!COURSE_SECTION[course]) return json({ error: 'COURSE must be foundational-class, discipleship-class or school-of-ministry' }, 400);
  const sb = db();
  if (!sb) return json({ error: 'Website database not configured' }, 500);

  let section = '';
  const questions: unknown[] = [];
  for (const it of (body.items ?? []).slice(0, 300)) {
    const t = String(it.type ?? '');
    const prompt = [it.title, it.help].filter(Boolean).join('\n').trim();
    if (t === 'SECTION_HEADER' || t === 'PAGE_BREAK') { if (it.title) section = String(it.title); continue; }
    const choices = (it.choices ?? []).map((c) => String(c.value ?? ''));
    const correct = (it.choices ?? []).findIndex((c) => c.correct);
    const isTF = choices.length === 2 && choices.every((c) => /^(true|false)$/i.test(c.trim()));
    const type = ['MULTIPLE_CHOICE', 'LIST', 'CHECKBOX'].includes(t) ? (isTF ? 'tf' : 'mcq') : t === 'PARAGRAPH_TEXT' ? 'essay' : t === 'TEXT' ? 'short' : '';
    if (!type || !prompt) continue; // name / email / date / scale questions aren't exam questions
    if (/^(full )?name|^e-?mail|^phone|^admission/i.test(String(it.title ?? '')) && (type === 'short')) continue;
    questions.push({ section, type, prompt, options: choices, correct, key_from_ai: correct < 0 && type !== 'short' && type !== 'essay', marks: Number(it.points) > 0 ? Number(it.points) : undefined });
  }
  const draft = cleanDraft({ title: body.title, instructions: body.description, duration_min: 60, questions });
  if (!draft.questions.length) return json({ error: 'No exam questions found in this Form.' }, 422);

  const { data: exam, error } = await sb.from('lms_exams').insert({
    course, title: draft.title, instructions: draft.instructions, duration_min: Math.min(180, Math.max(15, Math.round(draft.questions.reduce((m, q) => m + (q.type === 'essay' ? 15 : q.type === 'short' ? 3 : 1), 0)))),
    status: 'draft', source: `Google Form${body.formUrl ? ': ' + String(body.formUrl).slice(0, 300) : ''}`, created_by: 'Google Form',
  }).select('id').single();
  if (error || !exam) return json({ error: error?.message ?? 'Could not save' }, 500);
  const { error: e2 } = await sb.from('lms_exam_questions').insert(draft.questions.map((q, i) => ({
    exam_id: exam.id, position: i + 1, section: q.section, type: q.type, prompt: q.prompt, options: q.options, correct: q.correct, answer: q.answer, guide: q.guide, marks: q.marks,
  })));
  if (e2) { await sb.from('lms_exams').delete().eq('id', exam.id); return json({ error: e2.message }, 500); }
  const missing = draft.questions.filter((q) => q.check).length;
  return json({ ok: true, exam: exam.id, questions: draft.questions.length, missingKeys: missing });
};
