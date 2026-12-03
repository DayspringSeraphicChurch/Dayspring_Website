// Website → Google Sheets. The Apps Script calls this every night (and on demand) and writes the result
// into a "From website" tab, so anyone who prefers the spreadsheet sees the latest statuses.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../../lib/server';
import { env } from '../../../lib/env';

export const prerender = false;

const STATUS: Record<string, string> = { new: 'New', contacted: 'Contacted', visited: 'Visited', returned: 'Came back', member: 'Member', unreachable: 'No response', not_interested: 'Not interested' };
const APP: Record<string, string> = { pending: 'Pending', review: 'Under review', approved: 'Approved', waitlisted: 'Waitlisted', rejected: 'Rejected' };
const BR: Record<string, string> = { laibuga: 'Laibuga House', 'oke-aro': 'Oke-Aro' };

export const GET: APIRoute = async ({ url }) => {
  if (!sameSecret(url.searchParams.get('secret'), env('SHEETS_SYNC_SECRET'))) return json({ error: 'Wrong or missing secret' }, 401);
  const sb = db();
  if (!sb) return json({ error: 'Website database not configured' }, 500);
  const sheet = url.searchParams.get('sheet');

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

  return json({ error: 'Unknown sheet' }, 400);
};
