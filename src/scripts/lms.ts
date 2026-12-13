import { myAccess, can } from './access';
// Shared helpers for the e-learning portal (students) and its admin.
import { supabase } from './chat';

export const COURSES: Record<string, { title: string; short: string }> = {
  'foundational-class': { title: 'Foundational Class', short: 'Foundational' },
  'discipleship-class': { title: 'Discipleship Class', short: 'Discipleship' },
  'school-of-ministry': { title: 'Dayspring School of Ministry', short: 'School of Ministry' },
};
/** What one unit is called: School of Ministry has courses (DSM 101…), the classes have lessons. */
export const unit = (c: string) => (c === 'school-of-ministry' ? 'Course' : 'Lesson');
export const courseTitle = (c: string | null | undefined) => (c && COURSES[c]?.title) || 'All classes';

export type Lesson = { id: number; course: string; position: number; title: string; summary: string | null; pdf_path: string | null; assignment: string | null; pass_mark: number; published: boolean };
export type Enrollment = { id: number; user_id: string; course: string; status: 'pending' | 'approved' | 'rejected' | 'completed' | 'removed'; created_at: string; removed_at?: string | null; removed_by?: string; removed_from?: string; completed_at: string | null; certificate_no: string | null };
export type Student = { user_id: string; full_name: string; phone: string | null };

export const sb = () => supabase()!;
export const $ = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
export const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const param = (k: string) => new URLSearchParams(location.search).get(k);
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
export const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? '';

/** The signed-in user, or send them to the portal sign-in page. */
export async function requireUser() {
  const client = supabase();
  if (!client) { location.href = '/learn/portal/'; throw new Error('not configured'); }
  const { data } = await client.auth.getSession();
  if (!data.session) { location.href = `/learn/portal/?next=${encodeURIComponent(location.pathname + location.search)}`; throw new Error('signed out'); }
  return data.session.user;
}

/** Make sure the student profile (and any class chosen at sign-up) exist — works even when sign-up needed an email confirmation first. */
export async function ensureProfile(user: { id: string; user_metadata?: Record<string, unknown> }) {
  const client = sb();
  const meta = (user.user_metadata ?? {}) as { full_name?: string; phone?: string; course?: string };
  let { data: me } = await client.from('lms_students').select('*').eq('user_id', user.id).maybeSingle();
  if (!me && meta.full_name) {
    await client.from('lms_students').insert({ user_id: user.id, full_name: meta.full_name, phone: meta.phone ?? null });
    me = { user_id: user.id, full_name: meta.full_name, phone: meta.phone ?? null };
    if (meta.course && COURSES[meta.course]) await apply(user.id, meta.course, me as Student).catch(() => {}); // old self-sign-up accounts only
  }
  return me as Student | null;
}

/** Apply for a class, and let the church know by email (same form script as the website forms). */
export async function apply(userId: string, course: string, me: Student | null) {
  const { error } = await sb().from('lms_enrollments').insert({ user_id: userId, course });
  if (error && !/duplicate/i.test(error.message)) throw error;
  const FORMS = import.meta.env.PUBLIC_FORMS_URL as string | undefined;
  if (!error) {
    const data = new URLSearchParams({ kind: 'class', name: me?.full_name ?? '', phone: me?.phone ?? '', email: '', course: courseTitle(course), message: 'Applied in the student portal — approve at /Jay-of-clay-09/learning/', page: '/learn/portal/' });
    if (FORMS) fetch(FORMS, { method: 'POST', mode: 'no-cors', body: data }).catch(() => {});
    fetch('/api/alerts/form', { method: 'POST', body: data, keepalive: true }).catch(() => {}); // Telegram alert to the team
  }
}

export async function isAdmin() {
  return can(await myAccess(), 'learning');
}

/** Lessons of a course with the student's progress, and which one is open next. */
export async function courseState(course: string, userId: string) {
  const client = sb();
  const [{ data: lessons }, { data: prog }] = await Promise.all([
    client.from('lms_lessons').select('id,course,position,title,summary,pdf_path,assignment,pass_mark,published').eq('course', course).eq('published', true).order('position').order('id'),
    client.from('lms_progress').select('lesson_id,score,completed_at').eq('user_id', userId),
  ]);
  const done = new Map((prog ?? []).map((p) => [p.lesson_id as number, p as { score: number | null; completed_at: string }]));
  const list = (lessons ?? []) as Lesson[];
  const firstOpen = list.find((l) => !done.has(l.id));
  return {
    lessons: list.map((l) => ({ ...l, done: done.get(l.id) ?? null, state: done.has(l.id) ? 'done' : l.id === firstOpen?.id ? 'open' : 'locked' }) as Lesson & { done: { score: number | null; completed_at: string } | null; state: 'done' | 'open' | 'locked' }),
    doneCount: list.filter((l) => done.has(l.id)).length,
    total: list.length,
    next: firstOpen ?? null,
  };
}
