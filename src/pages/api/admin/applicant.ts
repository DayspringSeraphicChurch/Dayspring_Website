// Approve a Foundational Class application from the Google Form: makes their student-portal login,
// opens the class for them and gives them an admission number. Needs E-learning access.
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { db, isAdmin, json } from '../../../lib/server';
import { env } from '../../../lib/env';

export const prerender = false;

const WORDS = ['Grace', 'Light', 'Zion', 'Faith', 'Glory', 'Hope', 'Mercy', 'Shalom', 'Dayspring', 'Seraph'];
const makePassword = () => {
  const a = crypto.getRandomValues(new Uint32Array(3));
  return `${WORDS[a[0] % WORDS.length]}${WORDS[a[1] % WORDS.length]}${1000 + (a[2] % 9000)}`;
};
const PREFIX: Record<string, string> = { 'foundational-class': 'FC', 'discipleship-class': 'DC', 'school-of-ministry': 'SOM' };

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, ['learning', 'learn_fc', 'learn_dc', 'learn_som']))) return json({ error: 'You need access to this class to do this.' }, 401);
  const sb = db();
  if (!sb) return json({ error: 'Website database not configured' }, 500);
  let b: { id?: number; email?: string; force?: boolean };
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }

  const { data: app } = await sb.from('lms_applications').select('*').eq('id', Number(b.id)).maybeSingle();
  if (!app) return json({ error: 'Application not found.' }, 404);
  if (!(await isAdmin(request, ['learning', ({ 'foundational-class': 'learn_fc', 'discipleship-class': 'learn_dc', 'school-of-ministry': 'learn_som' } as Record<string, string>)[app.course] ?? 'learning']))) return json({ error: 'You don’t have access to this class.' }, 401);
  const email = String(b.email || app.email || '').trim().toLowerCase().replace(/^mailto:/, '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'This applicant has no email address. Add one first — they sign in with it.' }, 400);

  // Who is approving (for the record)
  const token = request.headers.get('authorization')!.replace(/^Bearer\s+/i, '');
  const asCaller = createClient(env('PUBLIC_SUPABASE_URL')!, env('PUBLIC_SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: me } = await asCaller.rpc('my_access');
  const reviewer = (me as { name?: string; email?: string } | null)?.name || (me as { email?: string } | null)?.email || '';

  // Find or create their login
  let userId: string | null = app.user_id;
  let password = '';
  if (!userId) {
    for (let page = 1; page <= 20 && !userId; page++) {
      const { data } = await sb.auth.admin.listUsers({ page, perPage: 200 });
      const hit = data?.users.find((u) => u.email?.toLowerCase() === email);
      if (hit) userId = hit.id;
      if (!data || data.users.length < 200) break;
    }
  }
  if (userId && !(b as { force?: boolean }).force) {
    const { data: staff } = await sb.from('admin_staff').select('name').eq('user_id', userId).maybeSingle();
    if (staff) return json({ confirm: `${email} is the sign-in of ${staff.name || 'a team member'} on the admin team. Approving will put THAT account in this class as “${app.full_name}”. Use the applicant’s own email instead — or continue only if this is a test.` });
  }
  if (!userId) {
    password = makePassword();
    const made = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: app.full_name, phone: app.phone, must_change_password: true } });
    if (!made.data.user) return json({ error: made.error?.message ?? 'Could not create their login.' }, 400);
    userId = made.data.user.id;
  }

  // Student profile + class place (needs the e-learning setup)
  const prof = await sb.from('lms_students').upsert({ user_id: userId, full_name: app.full_name.slice(0, 80), phone: app.phone.slice(0, 40) }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (prof.error) return json({ error: /does not exist|schema cache/.test(prof.error.message) ? 'The e-learning setup (SQL) hasn’t been run yet.' : prof.error.message }, 400);
  const enr = await sb.from('lms_enrollments').upsert({ user_id: userId, course: app.course, status: 'approved', decided_at: new Date().toISOString() }, { onConflict: 'user_id,course' });
  if (enr.error) return json({ error: enr.error.message }, 400);

  // Admission number: FC26-001, FC26-002…
  let admission = app.admission_no;
  if (!admission) {
    const yy = new Date().getFullYear().toString().slice(2);
    const pre = `${PREFIX[app.course] ?? 'DS'}${yy}-`;
    const { data: prev } = await sb.from('lms_applications').select('admission_no').like('admission_no', `${pre}%`);
    const max = Math.max(0, ...(prev ?? []).map((p) => Number(p.admission_no.slice(pre.length)) || 0));
    admission = `${pre}${String(max + 1).padStart(3, '0')}`;
  }
  const { error } = await sb.from('lms_applications').update({ status: 'approved', user_id: userId, email, admission_no: admission, reviewed_by: reviewer, reviewed_at: new Date().toISOString() }).eq('id', app.id);
  if (error) return json({ error: error.message }, 400);

  return json({ ok: true, email, password, admission, newAccount: !!password, phone: app.phone, name: app.full_name });
};
