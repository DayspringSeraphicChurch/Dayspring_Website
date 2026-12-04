// Exams: shared server helpers (AI import shape, tidying, Word reading). Server only.
import { inflateRawSync } from 'node:zlib';

export type ExamQ = {
  section: string;
  type: 'mcq' | 'tf' | 'short' | 'essay';
  prompt: string;
  options: string[];
  correct: number | null;
  answer: string;
  guide: string;
  marks: number;
  /** true when the answer key was worked out by the AI rather than given by the examiner */
  check?: boolean;
};
export type ExamDraft = { title: string; instructions: string; duration_min: number; questions: ExamQ[]; notes?: string };

export const COURSE_SECTION: Record<string, string> = { 'foundational-class': 'learn_fc', 'discipleship-class': 'learn_dc', 'school-of-ministry': 'learn_som' };

/** What Gemini must answer with. */
export const draftSchema = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    instructions: { type: 'STRING' },
    duration_min: { type: 'INTEGER' },
    notes: { type: 'STRING', description: 'Anything the examiner should check (missing answers, unclear questions). Empty if none.' },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          section: { type: 'STRING' },
          type: { type: 'STRING', enum: ['mcq', 'tf', 'short', 'essay'] },
          prompt: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          correct: { type: 'INTEGER', description: 'Index (from 0) of the right option for mcq/tf; -1 if none.' },
          key_from_ai: { type: 'BOOLEAN', description: 'true if the source did NOT give the answer and you worked it out' },
          answer: { type: 'STRING', description: 'Model answer for short/essay questions' },
          guide: { type: 'STRING', description: 'Marking guide: the points an examiner should look for' },
          marks: { type: 'NUMBER' },
        },
        required: ['section', 'type', 'prompt', 'options', 'correct', 'key_from_ai', 'answer', 'guide', 'marks'],
      },
    },
  },
  required: ['title', 'instructions', 'duration_min', 'questions', 'notes'],
};

export const importPrompt = (className: string) => `You are helping the examiner of "${className}" at Dayspring Seraphic Church (a Nigerian church) turn the Pastor's questions into a well-structured exam paper.

Rules:
- Use ONLY the questions in the material. Never invent, drop or merge questions. Keep the Pastor's wording; only fix obvious spelling slips. Keep Bible references exactly.
- Question types: "mcq" (choose one of several options), "tf" (true/false — options exactly ["True","False"]), "short" (one word to a few sentences), "essay" (explain / discuss / describe at length).
- Options: remove letters/numbers like "a)", "(B)", "iii." from the option text.
- Answer key: if the material shows the answer (an asterisk, **bold** or underlined text — shown as **like this** in Word files — "Ans:", ticked, or an answer list at the end), set "correct" to that option's index and key_from_ai=false. If it does not, work out the right answer from the Bible / sound Christian teaching, set it, and key_from_ai=true so the examiner checks it. For short and essay questions write a brief model answer and a marking guide of the key points (key_from_ai=true unless the material gave them).
- Marks: use the marks shown. If none are shown: mcq 1, tf 1, short 2, essay 10.
- Sections: keep the sections in the material (e.g. "Section A"). If there are none, group them as "Section A — Objective questions" (mcq and tf), "Section B — Short answers", "Section C — Essay questions", leaving out empty ones.
- Title: use the paper's title if there is one, otherwise "${className} Examination".
- Instructions: keep any given. Otherwise write short clear instructions for students (answer all questions unless told otherwise, how many marks, do not leave the exam page).
- duration_min: use the time given; otherwise a sensible time for the paper (roughly 1 min per objective question, 3 per short answer, 15 per essay), between 15 and 180.
- notes: list anything the examiner must check (answers you worked out, unclear or duplicated questions). Keep it short.`;

/** Tidy whatever the AI (or a Google Form) gave us into something safe to save. */
export function cleanDraft(raw: unknown): ExamDraft {
  const r = (raw ?? {}) as Record<string, unknown>;
  const qs = Array.isArray(r.questions) ? r.questions : [];
  const questions: ExamQ[] = qs.slice(0, 300).map((x) => {
    const q = (x ?? {}) as Record<string, unknown>;
    let type = (['mcq', 'tf', 'short', 'essay'].includes(String(q.type)) ? q.type : 'short') as ExamQ['type'];
    let options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 10) : [];
    let correct = Number.isInteger(q.correct) ? Number(q.correct) : -1;
    if (type === 'tf') {
      // keep True/False in that order
      const was = options[correct]?.toLowerCase();
      options = ['True', 'False'];
      correct = was === 'true' ? 0 : was === 'false' ? 1 : correct === 0 || correct === 1 ? correct : -1;
    }
    if (type === 'mcq' && options.length < 2) type = 'short';
    if (type === 'short' || type === 'essay') { options = []; correct = -1; }
    const marks = Number(q.marks);
    return {
      section: String(q.section ?? '').trim().slice(0, 160),
      type,
      prompt: String(q.prompt ?? '').trim().slice(0, 4000),
      options: options.map((o) => o.slice(0, 500)),
      correct: correct >= 0 && correct < options.length ? correct : null,
      answer: String(q.answer ?? '').trim().slice(0, 4000),
      guide: String(q.guide ?? '').trim().slice(0, 4000),
      marks: Number.isFinite(marks) && marks >= 0 && marks <= 1000 ? Math.round(marks * 100) / 100 : type === 'essay' ? 10 : type === 'short' ? 2 : 1,
      check: q.key_from_ai === true || q.check === true || ((type === 'mcq' || type === 'tf') && !(correct >= 0)),
    };
  }).filter((q) => q.prompt);
  const dur = Number(r.duration_min);
  return {
    title: String(r.title ?? '').trim().slice(0, 160) || 'Examination',
    instructions: String(r.instructions ?? '').trim().slice(0, 4000),
    duration_min: Number.isFinite(dur) ? Math.min(600, Math.max(5, Math.round(dur))) : 60,
    questions,
    notes: String(r.notes ?? '').trim().slice(0, 2000),
  };
}

/** Plain text of a Word (.docx) file — paragraphs and list items, one per line. */
export function docxText(buf: Buffer): string {
  // Find the central directory, then word/document.xml inside the zip.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70_000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a Word file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    if (name === 'word/document.xml') {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(start, start + csize);
      const xml = (method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
      return xml
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<\/w:p>/g, '\n')
        // keep bold / underline as a hint for the answer key
        .replace(/<w:r>(?:(?!<\/w:r>).)*?<w:(?:b|u)(?: [^>]*)?\/>(?:(?!<\/w:r>).)*?<w:t(?: [^>]*)?>([^<]*)<\/w:t>/gs, '<w:t>**$1**</w:t>')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
        .replace(/\*\*\*\*/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error('Not a Word file');
}
