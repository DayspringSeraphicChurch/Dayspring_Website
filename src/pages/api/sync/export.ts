// Website → Google Sheets. The Apps Script calls this every night (and on demand) and writes the result
// into a "From website" tab, so anyone who prefers the spreadsheet sees the latest statuses.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../../lib/server';
import { env } from '../../../lib/env';
import { moves, balance, BRANCH_LABEL, SERVICE_CAT, type Account, type Fund, type Tx, type ServiceEntry } from '../../../lib/finmath';

export const prerender = false;

const STATUS: Record<string, string> = { new: 'New', contacted: 'Contacted', visited: 'Visited', returned: 'Came back', member: 'Member', unreachable: 'No response', not_interested: 'Not interested' };
const APP: Record<string, string> = { pending: 'Pending', review: 'Under review', approved: 'Approved', waitlisted: 'Waitlisted', rejected: 'Rejected' };
const BR: Record<string, string> = { laibuga: 'Laibuga House', 'oke-aro': 'Oke-Aro' };

export const GET: APIRoute = async ({ url }) => {
  if (!sameSecret(url.searchParams.get('secret'), env('SHEETS_SYNC_SECRET'))) return json({ error: 'Wrong or missing secret' }, 401);
  const sb = db();
  if (!sb) return json({ error: 'Website database not configured' }, 500);
  const sheet = url.searchParams.get('sheet');

  if (sheet === 'backup') {
    // Weekly full copy for Google Drive (setup/full-backup-apps-script.gs): every table that holds church
    // records, raw, so it can be restored. Leaves out logs and passing data (chat, alerts sent, live checks).
    const TABLES = ['admin_staff', 'attendance', 'audio_messages', 'church_announcements', 'church_events', 'fin_accounts', 'fin_audit', 'fin_bank_imports',
      'fin_bank_lines', 'fin_branch_reports', 'fin_budgets', 'fin_cash_counts', 'fin_entries', 'fin_funds', 'fin_month_locks', 'fin_payees', 'fin_pledges',
      'fin_recon', 'fin_requests', 'fin_retirements', 'fin_tx', 'fin_units', 'followup_notes', 'followup_people', 'form_responses', 'forms', 'letters',
      'lms_announcements', 'lms_applications', 'lms_comments', 'lms_enrollments', 'lms_exam_answers', 'lms_exam_attempts', 'lms_exam_questions', 'lms_exams',
      'lms_lessons', 'lms_notes', 'lms_progress', 'lms_quiz', 'lms_students', 'lms_submissions', 'page_content', 'page_seo', 'prayer_excerpts', 'prayer_points',
      'sermon_meta', 'site_settings', 'testimonies', 'vision_goals', 'vision_milestones', 'vision_months', 'vision_prayed', 'vision_souls'];
    const out: Record<string, unknown[]> = {};
    const problems: string[] = [];
    for (const t of TABLES) {
      const rows: unknown[] = [];
      for (let i = 0; ; i += 1000) {
        const { data, error } = await sb.from(t).select('*').range(i, i + 999);
        if (error) { problems.push(t); break; }
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      out[t] = rows;
    }
    const counts = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]));
    return json({ made: new Date().toISOString(), counts, problems, tables: out });
  }

  if (sheet === 'firsttimers') {
    const [{ data: people }, { data: notes }] = await Promise.all([
      sb.from('followup_people').select('*').order('first_visit', { ascending: false }).limit(5000),
      sb.from('followup_notes').select('person_id, at, kind, body, by_name').order('at', { ascending: false }).limit(20000),
    ]);
    const last = new Map<number, { at: string; kind: string; body: string; by_name: string }>();
    const count = new Map<number, number>();
    for (const n of notes ?? []) { if (!last.has(n.person_id)) last.set(n.person_id, n); count.set(n.person_id, (count.get(n.person_id) ?? 0) + 1); }
    const headers = ['First visit', 'Name', 'Phone', 'Area', 'Branch', 'Type', 'Invited by', 'Wants membership', 'Status', 'Caller', 'Next contact', 'Calls / visits logged', 'Last contact', 'Last note', 'Prayer request', 'Source'];
    const rows = (people ?? []).map((p) => {
      const n = last.get(p.id);
      return [p.first_visit, p.name, p.phone, p.area, BR[p.branch] ?? p.branch, { first_timer: 'First timer', new_convert: 'New convert', returning: 'Returning', outreach: 'Outreach', other: 'Other' }[p.kind as string] ?? p.kind,
        p.invited_by, p.membership, STATUS[p.status] ?? p.status, p.assigned_to, p.next_contact ?? '', count.get(p.id) ?? 0,
        n ? n.at.slice(0, 10) : '', n ? `${n.kind}: ${n.body}${n.by_name ? ` (${n.by_name})` : ''}` : '', p.prayer, { form: 'Google Form', sheet: 'Sheet', evangelism: 'Evangelism', admin: 'Website' }[p.source as string] ?? p.source];
    });
    return json({ headers, rows, updated: new Date().toISOString() });
  }

  if (sheet === 'foundational') {
    const { data } = await sb.from('lms_applications').select('*').order('applied_at', { ascending: false }).limit(5000);
    const headers = ['Applied', 'Full name', 'Phone', 'Email', 'Status', 'Admission no.', 'Reviewed by', 'Reviewed on', 'Student portal login', 'Note'];
    const rows = (data ?? []).map((a) => [a.applied_at.slice(0, 10), a.full_name, a.phone, a.email, APP[a.status] ?? a.status, a.admission_no, a.reviewed_by, a.reviewed_at ? a.reviewed_at.slice(0, 10) : '', a.user_id ? 'Yes' : 'No', a.note]);
    return json({ headers, rows, updated: new Date().toISOString() });
  }

  if (sheet === 'finance') {
    // Everything, every branch — a full copy for the backup spreadsheet.
    const all = async (table: string, order = 'id') => {
      const out: any[] = [];
      for (let i = 0; ; i += 1000) {
        const { data, error } = await sb.from(table).select('*').order(order).range(i, i + 999);
        if (error) throw new Error(`${table}: ${error.message}`);
        out.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return out;
    };
    try {
      const [A, F, U, TX, SE, RQ, RT, BU, PL, PY, RC, BR, AT] = await Promise.all([
        all('fin_accounts'), all('fin_funds'), all('fin_units'), all('fin_tx', 'day'), all('fin_entries', 'day'), all('fin_requests'), all('fin_retirements'),
        all('fin_budgets'), all('fin_pledges'), all('fin_payees'), all('fin_recon'), all('fin_branch_reports'), all('attendance', 'day'),
      ]);
      const n = (v: unknown) => Number(v) || 0;
      const acct = (id: number | null) => A.find((a) => a.id === id)?.name ?? '';
      const fund = (id: number | null) => F.find((f) => f.id === id)?.name ?? '';
      const unit = (id: number | null) => U.find((u) => u.id === id)?.name ?? '';
      const br = (b: string | null) => (b ? BRANCH_LABEL[b] ?? b : '');
      const mv = moves(TX as Tx[], SE as ServiceEntry[], A as Account[], F as Fund[]);
      const pledgePaid = (id: number) => TX.filter((t) => t.pledge_id === id && t.kind === 'in').reduce((s, t) => s + n(t.amount), 0);
      const tabs = [
        { name: 'Balances', headers: ['Branch', 'Account', 'Type', 'Bank', 'Number', 'Opening balance', 'Opening date', 'Balance now', 'Active'],
          rows: A.map((a) => [br(a.branch), a.name, a.kind, a.bank, a.number, n(a.opening_balance), a.opening_date, balance(a as Account, mv), a.active ? 'Yes' : 'No']) },
        { name: 'Money in & out', headers: ['Date', 'Branch', 'In / Out', 'Category', 'Who', 'Description', 'Account', 'Fund', 'Department', 'In (NGN)', 'Out (NGN)', 'Source', 'On bank statement'],
          rows: mv.map((m) => [m.day, br(m.branch), { in: 'In', out: 'Out', tin: 'Transfer in', tout: 'Transfer out' }[m.kind], m.category, m.who, m.description, acct(m.account), fund(m.fund), unit(m.unit), m.delta > 0 ? m.delta : '', m.delta < 0 ? -m.delta : '', m.source === 'service' ? 'Treasury' : 'Finance', m.reconciled ? 'Yes' : '']) },
        { name: 'Service income', headers: ['Date', 'Branch', 'Service', 'For', 'Method', 'Amount', 'Note', 'Recorded by'],
          rows: SE.map((e) => [e.day, br(e.branch), e.service_name || e.service, SERVICE_CAT[e.category] ?? e.category, e.method, n(e.amount), e.note ?? '', e.entered_name ?? '']) },
        { name: 'Requests', headers: ['Asked on', 'Branch', 'Unit', 'Title', 'Reason', 'Asked by', 'Amount asked', 'Status', 'Approved', 'Decided by', 'Note', 'Paid', 'Paid on', 'Paid by', 'Spent (receipts)', 'Closed note'],
          rows: RQ.map((r) => [String(r.created_at).slice(0, 10), br(r.branch), r.unit_other || unit(r.unit_id), r.title, r.purpose, r.requester, n(r.amount), r.status, r.approved_amount ?? '', r.decided_by, r.decision_note, r.paid_amount ?? '', r.paid_at ?? '', r.paid_by, RT.filter((x) => x.request_id === r.id).reduce((s, x) => s + n(x.amount), 0), r.closed_note]) },
        { name: 'Receipts', headers: ['Request', 'Date', 'What was bought', 'Amount', 'Receipt photo saved'],
          rows: RT.map((x) => [RQ.find((r) => r.id === x.request_id)?.title ?? x.request_id, x.day, x.description, n(x.amount), x.receipt_path ? 'Yes' : 'No']) },
        { name: 'Budgets', headers: ['Year', 'Unit', 'Budget'], rows: BU.map((b) => [b.year, unit(b.unit_id), n(b.amount)]) },
        { name: 'Pledges', headers: ['Pledged on', 'Name', 'Phone', 'Project', 'Pledged', 'Paid', 'Balance', 'Due'],
          rows: PL.map((p) => [p.pledged_on, p.name, p.phone, fund(p.fund_id), n(p.amount), pledgePaid(p.id), n(p.amount) - pledgePaid(p.id), p.due_date ?? '']) },
        { name: 'Payroll', headers: ['Name', 'Branch', 'Role', 'Unit', 'Monthly', 'Bank', 'Account no.', 'Phone', 'Active'],
          rows: PY.map((p) => [p.name, br(p.branch), p.role, unit(p.unit_id), n(p.monthly), p.bank, p.account_no, p.phone, p.active ? 'Yes' : 'No']) },
        { name: 'Bank checks', headers: ['Account', 'Month', 'Statement balance', 'Done by', 'Done on'], rows: RC.map((r) => [acct(r.account_id), r.month, n(r.statement_balance), r.done_by, String(r.done_at).slice(0, 10)]) },
        { name: 'Branch reports', headers: ['Branch', 'Month', 'In', 'Out', 'Closing balance', 'Sent by', 'Status', 'Note', 'Central’s note'],
          rows: BR.map((r) => [br(r.branch), r.month, n(r.totals?.in), n(r.totals?.out), n(r.totals?.closing), r.submitted_by, r.status, r.note, r.review_note]) },
        { name: 'Attendance', headers: ['Date', 'Branch', 'Service', 'Congregants', 'First timers', 'Children', 'Online', 'Note'],
          rows: AT.map((a) => [a.day, br(a.branch), a.service_name || a.service, a.congregants, a.first_timers, a.children, a.online, a.note]) },
      ];
      const totals = A.filter((a) => a.active).map((a) => ({ name: a.name, balance: balance(a as Account, mv) }));
      return json({ tabs, totals, updated: new Date().toISOString() });
    } catch (e) {
      return json({ error: (e as Error).message }, 500);
    }
  }

  return json({ error: 'Unknown sheet' }, 400);
};
