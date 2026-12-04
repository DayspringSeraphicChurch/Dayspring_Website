// Suggests marks for short and essay answers with Gemini. The examiner sees the suggestion and
// comment, and decides — nothing counts until they accept it. Works in batches; the page calls
// again while there's more to do.
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { json } from '../../../lib/server';
import { env } from '../../../lib/env';
import { geminiJson } from '../../../lib/gemini';

export const prerender = false;
export const config = { maxDuration: 60 };

type Q = { id: number; type: string; prompt: string; answer: string; guide: string; marks: number };
type A = { attempt_id: number; question_id: number; text: string };

export const POST: APIRoute = async ({ request }) => {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const url = env('PUBLIC_SUPABASE_URL'), anon = env('PUBLIC_SUPABASE_ANON_KEY');
  if (!token || !url || !anon) return json({ error: 'Please sign in.' }, 401);
  const body = await request.json().catch(() => ({}));
  const examId = Number(body.exam_id);
  if (!examId) return json({ error: 'No exam' }, 400);
  // Everything runs as the signed-in examiner: the database only shows them their own classes.
  const sb = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: exam } = await sb.from('lms_exams').select('id, course, title').eq('id', examId).maybeSingle();
  if (!exam) return json({ error: 'You can’t mark this exam.' }, 403);
  const { data: qs } = await sb.from('lms_exam_questions').select('id, type, prompt, answer, guide, marks').eq('exam_id', examId).in('type', ['short', 'essay']);
  const questions = (qs ?? []) as Q[];
  if (!questions.length) return json({ done: 0, left: 0 });
  const { data: atts } = await sb.from('lms_exam_attempts').select('id').eq('exam_id', examId).neq('status', 'in_progress');
  const ids = (atts ?? []).map((a) => a.id);
  if (!ids.length) return json({ done: 0, left: 0 });
  const { data: ans } = await sb.from('lms_exam_answers').select('attempt_id, question_id, text')
    .in('attempt_id', ids).in('question_id', questions.map((q) => q.id)).is('mark', null).is('ai_mark', null).neq('text', '');
  const todo = ((ans ?? []) as A[]).filter((a) => a.text.trim());
  const started = Date.now();
  let done = 0;
  for (const q of questions) {
    const mine = todo.filter((a) => a.question_id === q.id);
    for (let i = 0; i < mine.length && Date.now() - started < 40_000; i += 25) {
      const batch = mine.slice(i, i + 25);
      const out = await geminiJson<{ results: { k: number; mark: number; comment: string }[] }>([{ text:
`You are helping an examiner at Dayspring Seraphic Church mark a ${q.type === 'essay' ? 'essay' : 'short-answer'} question from "${exam.title}".
Question (${q.marks} marks): ${q.prompt}
Model answer: ${q.answer || '(none given — use sound Bible teaching)'}
Marking guide: ${q.guide || '(none given)'}

Suggest a fair mark for each student's answer, from 0 to ${q.marks} (halves allowed), and a short kind comment (max 25 words) saying what was good or missing. Judge understanding, not grammar or spelling. A blank or off-topic answer gets 0.

Answers:
${batch.map((a, k) => `[${k}] ${a.text.slice(0, 6000)}`).join('\n\n')}` }],
        { type: 'OBJECT', properties: { results: { type: 'ARRAY', items: { type: 'OBJECT', properties: { k: { type: 'INTEGER' }, mark: { type: 'NUMBER' }, comment: { type: 'STRING' } }, required: ['k', 'mark', 'comment'] } } }, required: ['results'] },
        Math.max(8_000, 50_000 - (Date.now() - started)));
      if ('error' in out) return json({ error: out.error, done, left: todo.length - done }, 502);
      for (const r of out.results ?? []) {
        const a = batch[r.k];
        if (!a) continue;
        const mark = Math.min(q.marks, Math.max(0, Math.round(Number(r.mark) * 2) / 2));
        await sb.from('lms_exam_answers').update({ ai_mark: Number.isFinite(mark) ? mark : 0, ai_comment: String(r.comment ?? '').slice(0, 300) })
          .eq('attempt_id', a.attempt_id).eq('question_id', a.question_id);
        done++;
      }
    }
  }
  return json({ done, left: Math.max(0, todo.length - done) });
};
