// Follow-up engine (server only): starts a person's journey, sends each day's tasks on Telegram to
// whoever looks after them (team members and helpers), records outcomes from the Telegram buttons,
// and sends the Monday report.
import type { SupabaseClient } from '@supabase/supabase-js';
import { telegram } from './server';
import { alertTeam } from './alerts';
import { loadSettings } from './settings';
import { journeys, journeyFor, fill, waText, defaultTemplates, journeyNames, callName, type Journey } from './journeys';

type Sb = SupabaseClient;
export type FuPerson = {
  id: number; name: string; phone: string; gender: string; branch: string; kind: string; status: string;
  journey: string; staff_ids: string[]; helper_ids: number[]; consent_wa: boolean; first_visit: string;
  residency?: string; saved_when?: string; source?: string; area?: string; heard_via?: string; invited_by?: string; prayer?: string; note?: string;
};
type Task = { id: number; person_id: number; step: string; kind: 'call' | 'message'; title: string; template: string; due: string; status: string; nudged: string | null };

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 864e5);

export async function config(sb: Sb) {
  const { data } = await sb.from('followup_config').select('*').eq('id', 1).maybeSingle();
  return { heads: (data?.heads ?? []) as string[], converts: (data?.converts ?? []) as string[], templates: { ...defaultTemplates, ...((data?.templates ?? {}) as Record<string, string>) }, last_run: data?.last_run as string | null, last_report: data?.last_report as string | null };
}

/** Starts the journey for a new person: who looks after them, and their planned tasks. Sends today's tasks straight away. */
export async function startJourney(sb: Sb, personId: number, site: string) {
  const { data: p } = await sb.from('followup_people').select('*').eq('id', personId).maybeSingle<FuPerson>();
  if (!p || p.journey) return;
  const cfg = await config(sb);
  const j: Journey = journeyFor(p);
  const staff = p.staff_ids?.length ? p.staff_ids : (j === 'new_convert' || j === 'outreach_convert') && cfg.converts.length ? cfg.converts : cfg.heads;
  const start = p.first_visit > today() ? today() : p.first_visit;
  const rows = journeys[j].map((s) => ({ person_id: p.id, step: s.step, kind: s.kind, title: s.title, template: s.template ?? '', due: addDays(start, s.day) < today() ? today() : addDays(start, s.day) }))
    // Someone added long after they came: skip steps that no longer make sense (more than 3 days late).
    .filter((r, i) => daysBetween(addDays(start, journeys[j][i].day), today()) <= 3);
  await sb.from('followup_people').update({ journey: j, staff_ids: staff }).eq('id', p.id);
  if (rows.length) await sb.from('followup_tasks').upsert(rows, { onConflict: 'person_id,step', ignoreDuplicates: true });
  await sendDue(sb, site, p.id);
}

type Who = { key: string; name: string; chat: string; head: boolean };
async function lookAfters(sb: Sb, p: FuPerson, heads: string[]): Promise<Who[]> {
  const ids = [...new Set([...(p.staff_ids ?? [])])];
  const [{ data: st }, { data: hl }] = await Promise.all([
    ids.length ? sb.from('admin_staff').select('user_id, name, telegram_id').in('user_id', ids).eq('active', true) : Promise.resolve({ data: [] as { user_id: string; name: string; telegram_id: string }[] }),
    (p.helper_ids ?? []).length ? sb.from('followup_helpers').select('id, name, telegram_id').in('id', p.helper_ids).eq('active', true) : Promise.resolve({ data: [] as { id: number; name: string; telegram_id: string }[] }),
  ]);
  return [
    ...(st ?? []).map((s) => ({ key: 'u:' + s.user_id, name: s.name, chat: String(s.telegram_id ?? '').trim(), head: heads.includes(s.user_id) })),
    ...(hl ?? []).map((h) => ({ key: 'h:' + h.id, name: h.name, chat: String(h.telegram_id ?? '').trim(), head: false })),
  ].filter((w) => w.chat);
}

const OUT_CALL = [['reached', '✅ Reached'], ['no_answer', '📵 No answer'], ['coming', '⛪ Coming Sunday'], ['prayer', '🙏 Prayer need'], ['not_interested', '✋ Not interested'], ['wrong_number', '❌ Wrong number']] as const;
const OUT_MSG = [['sent', '✅ Sent'], ['no_whatsapp', '📵 Not on WhatsApp'], ['not_interested', '✋ Not interested']] as const;
export const outcomeLabel = Object.fromEntries([...OUT_CALL, ...OUT_MSG, ['returned', '🔁 Came back'], ['skipped', 'Skipped']]) as Record<string, string>;

function taskText(t: Task, p: FuPerson, text: string, late: number) {
  const bits = [p.phone && `📞 ${p.phone}`, p.area && `Lives: ${p.area}`, p.heard_via && `Heard via: ${p.heard_via}${p.invited_by ? ` (${p.invited_by})` : ''}`, p.prayer && `Prayer: ${p.prayer.slice(0, 200)}`].filter(Boolean);
  return [
    `${late >= 2 ? `⚠️ ${late} days late · ` : ''}${t.kind === 'call' ? '📞' : '💬'} ${t.title}`,
    `👤 ${p.name} · ${journeyNames[p.journey as Journey] ?? 'First timer'}${p.branch === 'oke-aro' ? ' · Oke-Aro' : ''}`,
    ...bits,
    ...(t.kind === 'message' ? ['', p.consent_wa ? 'Tap WhatsApp: the message is already typed, just press Send.' : '⚠️ They didn’t tick “contact me on WhatsApp” — call or text instead.', '', text] : []),
  ].join('\n').slice(0, 3900);
}

/** Sends this person's open tasks that are due (or one person's, right after they're added). */
export async function sendDue(sb: Sb, site: string, personId?: number) {
  await loadSettings();
  const cfg = await config(sb);
  const day = today();
  let q = sb.from('followup_tasks').select('*').eq('status', 'open').lte('due', day);
  q = personId ? q.eq('person_id', personId) : q.or(`nudged.is.null,nudged.lt.${day}`);
  const { data: tasks } = await q.order('due').limit(400);
  if (!tasks?.length) return 0;
  const pids = [...new Set(tasks.map((t) => t.person_id))];
  const { data: people } = await sb.from('followup_people').select('*').in('id', pids);
  const byId = new Map((people ?? []).map((p) => [p.id, p as FuPerson]));
  const { data: headRows } = cfg.heads.length ? await sb.from('admin_staff').select('user_id, name, telegram_id').in('user_id', cfg.heads).eq('active', true) : { data: [] };
  let sent = 0;
  const firstOfDay = new Set<string>();
  for (const t of tasks as Task[]) {
    const p = byId.get(t.person_id);
    if (!p || ['not_interested', 'unreachable', 'member'].includes(p.status)) { await sb.from('followup_tasks').update({ status: 'skipped', outcome: 'skipped' }).eq('id', t.id); continue; }
    const late = daysBetween(t.due, day);
    let who = await lookAfters(sb, p, cfg.heads);
    // 4+ days late: the heads get it too.
    if (late >= 4) for (const h of headRows ?? []) if (h.telegram_id && !who.some((w) => w.key === 'u:' + h.user_id)) who.push({ key: 'u:' + h.user_id, name: h.name, chat: String(h.telegram_id), head: true });
    if (!who.length) continue;
    for (const w of who) {
      if (!personId && !firstOfDay.has(w.chat)) {
        firstOfDay.add(w.chat);
        await telegram('sendMessage', { chat_id: w.chat, text: `🌅 Good morning ${w.name.split(' ')[0] || ''}! Here are today’s follow-ups. Tap a button under each one when it’s done.` }).catch(() => null);
      }
      const text = t.template ? fill(cfg.templates[t.template] ?? '', p, { sender: callName(w.name, ''), site }) : '';
      const wa = t.kind === 'message' && p.consent_wa ? waText(p.phone, text) : waText(p.phone, '');
      const outs = t.kind === 'call' ? OUT_CALL : OUT_MSG;
      const kb: { text: string; url?: string; callback_data?: string }[][] = [];
      if (wa) kb.push([{ text: t.kind === 'message' && p.consent_wa ? '💬 Open WhatsApp (message ready)' : '💬 WhatsApp', url: wa }]);
      for (let i = 0; i < outs.length; i += 2) kb.push(outs.slice(i, i + 2).map(([k, l]) => ({ text: l, callback_data: `fu:${t.id}:${k}` })));
      const r = await telegram('sendMessage', { chat_id: w.chat, text: taskText(t, p, text, late), link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: kb } }).catch(() => null);
      if (r?.ok) sent++;
    }
    await sb.from('followup_tasks').update({ nudged: day }).eq('id', t.id);
  }
  return sent;
}

/** A tap on a Telegram button under a task: record it, adjust the journey, and update the message. */
export async function handleTaskButton(sb: Sb, cb: { id: string; data: string; from: { id: number; first_name?: string }; message?: { chat: { id: number }; message_id: number; text?: string } }) {
  const [, idS, outcome] = cb.data.split(':');
  const answer = (text: string) => telegram('answerCallbackQuery', { callback_query_id: cb.id, text });
  const { data: t } = await sb.from('followup_tasks').select('*').eq('id', Number(idS)).maybeSingle<Task & { outcome: string; done_by: string }>();
  if (!t) return answer('That task no longer exists.');
  const { data: p } = await sb.from('followup_people').select('*').eq('id', t.person_id).maybeSingle<FuPerson>();
  if (!p) return answer('That person was removed.');
  const cfg = await config(sb);
  const me = String(cb.from.id);
  // Only people looking after this person (or the heads / full access) can record it.
  const who = await lookAfters(sb, p, cfg.heads);
  const { data: staffMe } = await sb.from('admin_staff').select('name, role, sections').eq('telegram_id', me).eq('active', true).maybeSingle();
  const allowed = who.some((w) => w.chat === me) || staffMe?.role === 'owner' || (staffMe?.sections ?? []).includes('followup');
  if (!allowed) return answer('This follow-up isn’t assigned to you.');
  const byName = who.find((w) => w.chat === me)?.name || staffMe?.name || cb.from.first_name || 'Telegram';
  const done = (o: string) => ({ status: 'done', outcome: o, done_at: new Date().toISOString(), done_by: byName });

  if (t.status !== 'open') { await answer(`Already recorded by ${t.done_by || 'someone'}: ${outcomeLabel[t.outcome] ?? t.outcome}`); }
  else {
    await sb.from('followup_tasks').update(done(outcome)).eq('id', t.id);
    const patch: Record<string, unknown> = { last_contact: new Date().toISOString() };
    if (['reached', 'coming', 'prayer', 'sent'].includes(outcome) && p.status === 'new') patch.status = 'contacted';
    if (outcome === 'no_answer' && !/-r2$/.test(t.step)) {
      const step = t.step.replace(/-r1$/, '') + (t.step.endsWith('-r1') ? '-r2' : '-r1');
      await sb.from('followup_tasks').upsert({ person_id: p.id, step, kind: 'call', title: `Try again: ${t.title.replace(/^Try again: /, '')}`, due: addDays(today(), 2) }, { onConflict: 'person_id,step', ignoreDuplicates: true });
    }
    if (outcome === 'no_whatsapp') await sb.from('followup_tasks').upsert({ person_id: p.id, step: t.step + '-call', kind: 'call', title: `Call instead (not on WhatsApp): ${t.title}`, due: addDays(today(), 1) }, { onConflict: 'person_id,step', ignoreDuplicates: true });
    if (outcome === 'not_interested' || outcome === 'wrong_number') {
      patch.status = outcome === 'not_interested' ? 'not_interested' : 'unreachable';
      await sb.from('followup_tasks').update({ status: 'skipped', outcome: 'skipped' }).eq('person_id', p.id).eq('status', 'open');
    }
    if (outcome === 'prayer') await alertTeam('prayer', `🙏 Prayer need from follow-up: ${p.name}${p.prayer ? `\n${p.prayer.slice(0, 400)}` : ''}\n(recorded by ${byName}; please call them for details)`);
    await sb.from('followup_people').update(patch).eq('id', p.id);
    await sb.from('followup_notes').insert({ person_id: p.id, kind: t.kind === 'call' ? 'call' : 'whatsapp', body: `${t.title}: ${outcomeLabel[outcome] ?? outcome}`, by_name: byName, by_user: null });
    await answer('Saved, thank you!');
  }
  if (cb.message) {
    const keep = (cb.message.text ?? '').split('\n').slice(0, 2).join('\n');
    const { data: fresh } = await sb.from('followup_tasks').select('outcome, done_by').eq('id', t.id).maybeSingle();
    await telegram('editMessageText', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: `${keep}\n\n${outcomeLabel[fresh?.outcome ?? outcome] ?? outcome} — ${fresh?.done_by || byName}` }).catch(() => null);
  }
}

/** Once a day (after 7 AM Lagos), from the scheduler: send due tasks; on Mondays, the weekly report. */
export async function dailyRun(sb: Sb, site: string) {
  const day = today();
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', hour12: false }));
  const cfg = await config(sb).catch(() => null);
  if (!cfg || hour < 7 || cfg.last_run === day) return { ran: false };
  await sb.from('followup_config').update({ last_run: day }).eq('id', 1);
  const sent = await sendDue(sb, site);
  let report = false;
  if (new Date(day + 'T12:00:00Z').getUTCDay() === 1 && cfg.last_report !== day) { await weeklyReport(sb, site); await sb.from('followup_config').update({ last_report: day }).eq('id', 1); report = true; }
  return { ran: true, sent, report };
}

async function weeklyReport(sb: Sb, site: string) {
  const since = addDays(today(), -7), month = addDays(today(), -30);
  const [{ data: wk }, { data: mo }, { data: late }, { data: done }] = await Promise.all([
    sb.from('followup_people').select('id, journey, status').gte('first_visit', since),
    sb.from('followup_people').select('id, status, visits').gte('first_visit', month),
    sb.from('followup_tasks').select('id').eq('status', 'open').lt('due', addDays(today(), -1)),
    sb.from('followup_tasks').select('id').eq('status', 'done').gte('done_at', since + 'T00:00:00Z'),
  ]);
  const count = (xs: { journey?: string }[] | null, j: string) => (xs ?? []).filter((x) => x.journey === j).length;
  const back = (mo ?? []).filter((x) => (x.visits ?? 1) > 1 || ['returned', 'member'].includes(x.status)).length;
  const text = [
    '📊 Follow-up — weekly report',
    '',
    `Last 7 days: ${(wk ?? []).length} new (${count(wk, 'first_timer')} first timers, ${count(wk, 'new_convert')} new converts, ${count(wk, 'visitor')} visitors, ${count(wk, 'outreach')} from outreach)`,
    `Last 30 days: ${(mo ?? []).length} new, ${back} have come back at least once`,
    `Follow-ups done this week: ${(done ?? []).length}`,
    `Overdue now: ${(late ?? []).length}${(late ?? []).length ? ' ⚠️' : ' ✅'}`,
    '',
    `${site}/Jay-of-clay-09/followup/`,
  ].join('\n');
  await alertTeam('firsttimer', text);
}

/** "I've been here before": count the visit and tell whoever looks after them. */
export async function checkIn(sb: Sb, site: string, p: FuPerson) {
  const cfg = await config(sb);
  await sb.from('followup_people').update({ visits: ((p as { visits?: number }).visits ?? 1) + 1, status: ['new', 'contacted', 'visited'].includes(p.status) ? 'returned' : p.status, last_contact: new Date().toISOString() }).eq('id', p.id);
  await sb.from('followup_notes').insert({ person_id: p.id, kind: 'visit', body: `Came back (checked in on the website, ${today()})`, by_name: 'Website', by_user: null });
  for (const w of await lookAfters(sb, p, cfg.heads)) await telegram('sendMessage', { chat_id: w.chat, text: `🔁 ${p.name} came back to church today! (${p.phone})\nA quick “so good to see you again” goes a long way.\n${site}/Jay-of-clay-09/followup/` }).catch(() => null);
}
