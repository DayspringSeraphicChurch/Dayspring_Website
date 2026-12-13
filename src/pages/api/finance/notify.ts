// Telegram alerts for money requests. Called by the website right after something happens:
//   new      → the Pastor (and full-access people): "A request is waiting for your approval"
//   decided  → the person who asked, and the finance office
//   paid     → the person who asked: "Money paid — please add receipts"
//   retired  → the finance office: "Receipts sent — please check"
// People get alerts once their Telegram ID is saved in Team & access (they get it by sending /start to the bot).
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { db, json, telegram } from '../../../lib/server';
import { env } from '../../../lib/env';
import { siteUrl } from '../../../lib/notify';
import { BRANCH_LABEL } from '../../../lib/finmath';

export const prerender = false;
const naira = (n: number) => '₦' + Number(n || 0).toLocaleString('en-NG');

export const POST: APIRoute = async ({ request, url }) => {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const sb = db();
  if (!token || !sb) return json({ ok: false }, 401);
  const asCaller = createClient(env('PUBLIC_SUPABASE_URL')!, env('PUBLIC_SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: me } = await asCaller.rpc('my_access');
  if (!me) return json({ ok: false }, 401);

  const { event, id } = await request.json().catch(() => ({}));
  const { data: r } = await sb.from('fin_requests').select('*').eq('id', Number(id)).maybeSingle();
  if (!r) return json({ ok: false }, 404);
  // Only send for what has actually just happened.
  const expected: Record<string, string[]> = { new: ['pending'], decided: ['approved', 'rejected'], paid: ['paid'], retired: ['retired'] };
  if (!expected[event]?.includes(r.status)) return json({ ok: false, reason: 'status' });

  const { data: staff } = await sb.from('admin_staff').select('user_id, name, role, sections, branches, telegram_id, active').eq('active', true);
  const people = (staff ?? []).filter((s) => s.telegram_id && (s.role === 'owner' || !s.branches?.length || s.branches.includes(r.branch)));
  const approvers = people.filter((s) => s.role === 'owner' || s.sections?.includes('approve'));
  const office = people.filter((s) => s.role === 'owner' || s.sections?.includes('finance'));
  const asker = people.filter((s) => s.user_id === r.requested_by);
  const { data: unit } = r.unit_id ? await sb.from('fin_units').select('name').eq('id', r.unit_id).maybeSingle() : { data: null };
  const dept = r.unit_other || unit?.name || 'A department';
  const site = siteUrl(url.origin);
  const where = r.branch !== 'laibuga' ? ` (${BRANCH_LABEL[r.branch]})` : '';

  let to: typeof people = [], text = '';
  if (event === 'new') {
    to = approvers;
    text = `🙏 New money request${where}\n\n${dept}: ${r.title}\nAmount: ${naira(r.amount)}\nAsked by: ${r.requester}${r.needed_by ? `\nNeeded by: ${r.needed_by}` : ''}${r.purpose ? `\n\nReason: ${String(r.purpose).slice(0, 600)}` : ''}\n\nApprove or decline: ${site}/Jay-of-clay-09/requests/`;
  } else if (event === 'decided') {
    to = [...asker, ...(r.status === 'approved' ? office : [])];
    text = r.status === 'approved'
      ? `✅ Approved${where}: ${dept} — ${r.title}\n${naira(r.approved_amount ?? r.amount)} approved by ${r.decided_by}.${r.decision_note ? `\nNote: ${r.decision_note}` : ''}\n\nFinance office: pay it here → ${site}/Jay-of-clay-09/finance/#requests`
      : `❌ Not approved: ${dept} — ${r.title} (${naira(r.amount)})${r.decision_note ? `\nNote: ${r.decision_note}` : ''}\n\n${site}/Jay-of-clay-09/requests/`;
  } else if (event === 'paid') {
    to = asker;
    text = `💸 ${naira(r.paid_amount)} has been paid for “${r.title}”.\n\nAfter spending it, add the receipts here (take a photo of each one): ${site}/Jay-of-clay-09/requests/`;
  } else if (event === 'retired') {
    to = office;
    text = `🧾 Receipts sent${where}: ${dept} — ${r.title}\nPaid ${naira(r.paid_amount)}. Please check and close: ${site}/Jay-of-clay-09/finance/#requests`;
  }
  const seen = new Set<string>();
  let sent = 0;
  for (const p of to) {
    if (seen.has(p.telegram_id)) continue;
    seen.add(p.telegram_id);
    const res = await telegram('sendMessage', { chat_id: p.telegram_id, text, link_preview_options: { is_disabled: true } }).catch(() => null);
    if (res?.ok) sent++;
  }
  return json({ ok: true, sent });
};
