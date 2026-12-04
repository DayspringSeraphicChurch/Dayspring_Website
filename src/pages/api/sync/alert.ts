// Bank alert e-mails → website. The Apps Script in the church Gmail sends each new Providus / Globus
// alert here; the AI reads it and it becomes a bank line waiting to be matched in Finance → Bank & cash.
import type { APIRoute } from 'astro';
import { db, json, sameSecret } from '../../../lib/server';
import { env } from '../../../lib/env';
import { geminiJson } from '../../../lib/gemini';
import { parseAlert } from '../../../lib/alertparse';

export const prerender = false;

type Alert = { is_transaction: boolean; account_number: string; type: string; amount: number; date: string; narration: string; balance: number | null; ref: string };

export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => ({}));
  if (!sameSecret(body.secret, env('SHEETS_SYNC_SECRET'))) return json({ error: 'Wrong or missing secret' }, 401);
  const sb = db();
  if (!sb) return json({ error: 'Database not configured' }, 500);
  const id = String(body.id ?? '').slice(0, 120);
  if (!id) return json({ error: 'No message id' }, 400);
  const { data: seen } = await sb.from('fin_bank_lines').select('id').eq('ext_id', `mail:${id}`).maybeSingle();
  if (seen) return json({ ok: true, skipped: 'already imported' });

  const subject = String(body.subject ?? '').slice(0, 300), raw = String(body.text ?? '').slice(0, 8000);
  // Not an alert (newsletters, "statement ready", OTPs…) → nothing to do.
  if (!/alert|credit|debit|transaction/i.test(subject) || /digest|newsletter|statement is ready|otp|token/i.test(subject))
    return json({ ok: true, skipped: 'not a transaction alert' });

  // 1) Read the labelled fields directly (fast, no AI). 2) Only if that fails, ask the AI.
  let a: Alert | null = null;
  const p = parseAlert(subject, raw);
  if (p) a = { is_transaction: true, account_number: p.account, type: p.type, amount: p.amount, date: p.date ?? '', narration: p.narration, balance: p.balance, ref: p.ref };
  else {
    const text = `From: ${String(body.from ?? '').slice(0, 200)}\nSubject: ${subject}\nDate: ${String(body.date ?? '')}\n\n${raw.slice(0, 6000)}`;
    const r = await geminiJson<Alert>([{ text: `This is an e-mail from a Nigerian bank. If it is a transaction alert (credit or debit on an account), extract: the account number (or the masked digits shown), type "credit" or "debit", the amount in Naira as a plain number, the transaction date as YYYY-MM-DD (day comes before month in Nigerian dates), the narration/description in full, the available balance after the transaction if shown, and any reference. If it is NOT a transaction alert, set is_transaction to false.\n\n${text}` }],
      { type: 'OBJECT', properties: { is_transaction: { type: 'BOOLEAN' }, account_number: { type: 'STRING' }, type: { type: 'STRING' }, amount: { type: 'NUMBER' }, date: { type: 'STRING' }, narration: { type: 'STRING' }, balance: { type: 'NUMBER', nullable: true }, ref: { type: 'STRING' } }, required: ['is_transaction'] }, 20_000);
    if ('error' in r) return json({ error: `${r.error} First lines: ${raw.replace(/\s+/g, ' ').slice(0, 220)}` }, 502);
    a = r;
  }
  if (!a.is_transaction || !(Number(a.amount) > 0)) return json({ ok: true, skipped: 'not a transaction' });
  const mailDay = /^\d{4}-\d{2}-\d{2}/.test(String(body.date ?? '')) ? String(body.date).slice(0, 10) : null;

  // Which of our accounts? Match the last digits of the account number.
  // Masked numbers like 13******59 or 130****459: match the visible start and end.
  const shown = String(a.account_number ?? '').replace(/[^\dX*•]/gi, '');
  const [pre, post] = /[x*•]/i.test(shown) ? [shown.split(/[x*•]+/i)[0], shown.split(/[x*•]+/i).pop() ?? ''] : ['', shown];
  const tail = post.slice(-4);
  const { data: accts } = await sb.from('fin_accounts').select('id, number, bank, name').eq('active', true);
  const fits = (n: string) => { const d = n.replace(/\D/g, ''); return !!d && (pre + post).length >= 3 && d.startsWith(pre) && d.endsWith(post); };
  const fromBank = (accts ?? []).filter((x) => x.number && x.bank && new RegExp(x.bank.split(' ')[0], 'i').test(`${body.from} ${subject}`));
  const acct = (accts ?? []).find((x) => fits(x.number)) ?? (fromBank.length === 1 ? fromBank[0] : undefined);
  if (!acct) return json({ error: `No account in Finance → Settings ends with ${tail || '(no number in the e-mail)'} — add it, then this alert will come in.` }, 400);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : mailDay ?? new Date().toISOString().slice(0, 10);
  const credit = /credit|cr\b/i.test(a.type) ? Number(a.amount) : 0, debit = credit ? 0 : Number(a.amount);
  const { error } = await sb.from('fin_bank_lines').insert({ account_id: acct.id, day, narration: String(a.narration ?? '').slice(0, 500), credit, debit, balance: a.balance ?? null, ref: String(a.ref ?? '').slice(0, 80), source: 'alert', ext_id: `mail:${id}` });
  if (error && !/duplicate/i.test(error.message)) return json({ error: error.message }, 400);
  return json({ ok: true, account: acct.name, credit, debit, day });
};
