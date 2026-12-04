// Reads a bank statement PDF (or photo) with AI and returns its lines for the finance office to check
// before saving. Also checks the arithmetic: opening + money in − money out must equal closing.
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { json } from '../../../lib/server';
import { env } from '../../../lib/env';
import { geminiJson } from '../../../lib/gemini';

export const prerender = false;

type Line = { date: string; narration: string; credit: number; debit: number; balance: number | null; ref: string };
type Out = { account_number: string; period_from: string; period_to: string; opening: number | null; closing: number | null; lines: Line[] };

export const POST: APIRoute = async ({ request }) => {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Please sign in.' }, 401);
  const sb = createClient(env('PUBLIC_SUPABASE_URL')!, env('PUBLIC_SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  if (!(await sb.rpc('fin_office')).data) return json({ error: 'Only the finance office can load statements.' }, 401);
  const { path } = await request.json().catch(() => ({}));
  const { data: file, error } = await sb.storage.from('fin-receipts').download(String(path ?? ''));
  if (error || !file) return json({ error: 'Could not open the statement file.' }, 404);
  if (file.size > 15 * 1024 * 1024) return json({ error: 'That file is over 15 MB. Download one month at a time.' }, 400);
  const mime = file.type || (String(path).endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const data = Buffer.from(await file.arrayBuffer()).toString('base64');

  const schema = {
    type: 'OBJECT',
    properties: {
      account_number: { type: 'STRING' }, period_from: { type: 'STRING' }, period_to: { type: 'STRING' },
      opening: { type: 'NUMBER', nullable: true }, closing: { type: 'NUMBER', nullable: true },
      lines: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        date: { type: 'STRING' }, narration: { type: 'STRING' }, credit: { type: 'NUMBER' }, debit: { type: 'NUMBER' }, balance: { type: 'NUMBER', nullable: true }, ref: { type: 'STRING' },
      }, required: ['date', 'narration', 'credit', 'debit'] } },
    },
    required: ['lines'],
  };
  const out = await geminiJson<Out>([
    { inlineData: { mimeType: mime, data } },
    { text: `This is a Nigerian bank account statement (Naira). Copy EVERY transaction row, in order, exactly as printed — do not skip, merge or summarise any row.
For each row give: date as YYYY-MM-DD (value date if both are shown; Nigerian statements print day before month), narration/description in full, credit (money in) and debit (money out) as plain numbers (0 when empty), the running balance if shown, and any reference/transaction ID.
Also give the account number, the statement period (YYYY-MM-DD), the opening balance and the closing balance. Ignore page headers, footers and totals rows.` },
  ], schema, 55_000);
  if ('error' in out) return json({ error: /too long/.test(out.error) ? 'The AI took too long. Try again, or download one month at a time.' : out.error }, 502);

  const clean = (out.lines ?? []).filter((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.date) && (Number(l.credit) > 0 || Number(l.debit) > 0))
    .map((l) => ({ date: l.date, narration: String(l.narration ?? '').replace(/\s+/g, ' ').trim().slice(0, 500), credit: Math.round(Number(l.credit || 0) * 100) / 100, debit: Math.round(Number(l.debit || 0) * 100) / 100, balance: l.balance == null ? null : Number(l.balance), ref: String(l.ref ?? '').slice(0, 80) }));
  const tin = clean.reduce((s, l) => s + l.credit, 0), tout = clean.reduce((s, l) => s + l.debit, 0);
  const expected = out.opening != null ? Math.round((out.opening + tin - tout) * 100) / 100 : null;
  // Check each running balance too, to point at a misread row.
  let firstBad: number | null = null;
  for (let i = 1; i < clean.length; i++) {
    const a = clean[i - 1], b = clean[i];
    if (a.balance != null && b.balance != null && Math.abs(a.balance + b.credit - b.debit - b.balance) > 0.5) { firstBad = i; break; }
  }
  return json({
    account_number: out.account_number ?? '', period_from: out.period_from ?? '', period_to: out.period_to ?? '',
    opening: out.opening, closing: out.closing, lines: clean, total_in: tin, total_out: tout,
    adds_up: expected != null && out.closing != null ? Math.abs(expected - out.closing) < 1 : null,
    difference: expected != null && out.closing != null ? Math.round((out.closing - expected) * 100) / 100 : null,
    check_row: firstBad,
  });
};
