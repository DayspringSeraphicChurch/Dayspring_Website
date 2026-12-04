// Shared bits for the Finance office and the Requests page: types, categories, loading and balances.
import { supabase } from './chat';

export type Account = { id: number; name: string; kind: 'bank' | 'cash' | 'other'; bank: string; number: string; opening_balance: number; opening_date: string; receives: string; active: boolean; sort: number };
export type Fund = { id: number; name: string; kind: 'general' | 'project' | 'welfare' | 'other'; description: string; target: number | null; deadline: string | null; active: boolean; sort: number };
export type Unit = { id: number; name: string; active: boolean };
export type Tx = { id: number; day: string; kind: 'in' | 'out' | 'transfer'; account_id: number; to_account_id: number | null; fund_id: number | null; unit_id: number | null; category: string; amount: number; who: string; description: string; reference: string; request_id: number | null; pledge_id: number | null; payroll_id: number | null; receipt_path: string | null; reconciled: boolean; entered_name: string; created_at: string };
export type ServiceEntry = { id: number; day: string; branch: string; service: string; service_name: string; category: string; amount: number; method: string; account_id: number | null; fund_id: number | null; reconciled?: boolean };
export type Request = { id: number; created_at: string; unit_id: number | null; requested_by: string; requester: string; title: string; purpose: string; items: { item: string; qty: number; cost: number }[]; amount: number; needed_by: string | null; fund_id: number | null; status: 'pending' | 'approved' | 'rejected' | 'paid' | 'retired' | 'closed' | 'cancelled'; approved_amount: number | null; decided_by: string; decided_at: string | null; decision_note: string; paid_amount: number | null; paid_at: string | null; paid_by: string; pay_tx_id: number | null; closed_note: string };
export type Retirement = { id: number; request_id: number; day: string; description: string; amount: number; receipt_path: string | null; created_at: string };

export const OUT_CATS = [
  'Salaries & stipends', 'Honorarium (guest ministers)', 'Rent & facility', 'Electricity, fuel & water', 'Repairs & maintenance',
  'Equipment & instruments', 'Media & publicity', 'Transport & logistics', 'Hospitality & refreshments', 'Welfare & benevolence',
  'Outreach & evangelism', 'Programmes & events', 'Office & admin', 'Bank charges', 'Building project', 'Missions & giving', 'Department request', 'Other',
];
export const IN_CATS = ['Donation / gift', 'Project donation', 'Pledge redemption', 'Rent received', 'Sales (books, media)', 'Bank interest', 'Refund / unspent money returned', 'Other income'];
/** Service income categories (from Treasury) shown in statements. */
export const SERVICE_CAT: Record<string, string> = { tithe: 'Tithes', offering: 'Offerings', thanksgiving: 'Thanksgiving', seed: 'Seeds / special seeds', building: 'Building / project (service)', pledge: 'Pledge redemption (service)', welfare: 'Welfare (service)', special: 'Special offerings', other: 'Other service income' };

export const STATUS: Record<Request['status'], { label: string; tone: string; hint: string }> = {
  pending: { label: 'Waiting for the Pastor', tone: 'wait', hint: 'The Pastor has not decided yet.' },
  approved: { label: 'Approved — to be paid', tone: 'go', hint: 'Approved. The finance office will pay it.' },
  rejected: { label: 'Not approved', tone: 'no', hint: '' },
  paid: { label: 'Paid — add receipts', tone: 'act', hint: 'Money has been paid. Add how it was spent, with receipts.' },
  retired: { label: 'Receipts sent — being checked', tone: 'wait', hint: 'The finance office is checking the receipts.' },
  closed: { label: 'Completed', tone: 'done', hint: '' },
  cancelled: { label: 'Cancelled', tone: 'no', hint: '' },
};

export const sb = () => supabase()!;

/** All rows of a table (pages of 1000). */
export async function all<T>(table: string, build?: (q: any) => any): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    let q = sb().from(table).select('*');
    if (build) q = build(q);
    const { data, error } = await q.range(i, i + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}
export const num = (v: unknown) => Number(v) || 0;

/** Which account service income landed in: the one chosen, else the account set to receive that method. */
export function serviceAccount(e: ServiceEntry, accounts: Account[]) {
  if (e.account_id) return e.account_id;
  const by = (m: string) => accounts.find((a) => a.receives === m)?.id ?? null;
  return e.method === 'transfer' || e.method === 'pos' ? by('transfer') ?? by('cash') : by('cash') ?? by('transfer');
}
/** Which fund service income belongs to. */
export function serviceFund(e: ServiceEntry, funds: Fund[]) {
  if (e.fund_id) return e.fund_id;
  const find = (re: RegExp) => funds.find((f) => re.test(f.name))?.id;
  if (e.category === 'building') return find(/building/i) ?? general(funds);
  if (e.category === 'welfare') return find(/welfare/i) ?? general(funds);
  return general(funds);
}
export const general = (funds: Fund[]) => funds.find((f) => f.kind === 'general')?.id ?? funds[0]?.id ?? null;

/** One list of money movements, service income included, for balances and statements. */
export type Move = { day: string; account: number | null; delta: number; fund: number | null; unit: number | null; kind: 'in' | 'out' | 'tin' | 'tout'; category: string; who: string; description: string; source: 'service' | 'ledger'; id: number; reconciled: boolean; tx?: Tx; entry?: ServiceEntry };
export function moves(tx: Tx[], entries: ServiceEntry[], accounts: Account[], funds: Fund[]): Move[] {
  const out: Move[] = [];
  const gen = general(funds);
  for (const t of tx) {
    const amt = num(t.amount);
    if (t.kind === 'in') out.push({ day: t.day, account: t.account_id, delta: amt, fund: t.fund_id ?? gen, unit: t.unit_id, kind: 'in', category: t.category, who: t.who, description: t.description, source: 'ledger', id: t.id, reconciled: t.reconciled, tx: t });
    if (t.kind === 'out') out.push({ day: t.day, account: t.account_id, delta: -amt, fund: t.fund_id ?? gen, unit: t.unit_id, kind: 'out', category: t.category, who: t.who, description: t.description, source: 'ledger', id: t.id, reconciled: t.reconciled, tx: t });
    if (t.kind === 'transfer') {
      out.push({ day: t.day, account: t.account_id, delta: -amt, fund: null, unit: null, kind: 'tout', category: 'Transfer', who: '', description: t.description, source: 'ledger', id: t.id, reconciled: t.reconciled, tx: t });
      out.push({ day: t.day, account: t.to_account_id, delta: amt, fund: null, unit: null, kind: 'tin', category: 'Transfer', who: '', description: t.description, source: 'ledger', id: t.id, reconciled: t.reconciled, tx: t });
    }
  }
  for (const e of entries) {
    out.push({ day: e.day, account: serviceAccount(e, accounts), delta: num(e.amount), fund: serviceFund(e, funds), unit: null, kind: 'in', category: SERVICE_CAT[e.category] ?? e.category, who: '', description: `${e.service_name || e.service} service`, source: 'service', id: e.id, reconciled: !!e.reconciled, entry: e });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
/** Balance of an account at the end of a day (or today). */
export function balance(a: Account, ms: Move[], upTo = '9999-12-31') {
  return num(a.opening_balance) + ms.filter((m) => m.account === a.id && m.day >= a.opening_date && m.day <= upTo).reduce((s, m) => s + m.delta, 0);
}

/** Upload a receipt photo/PDF to the private bucket under the uploader's folder. Returns its path. */
export async function uploadReceipt(file: File) {
  const { data: u } = await sb().auth.getUser();
  if (!u.user) throw new Error('Please sign in again.');
  if (file.size > 10 * 1024 * 1024) throw new Error('That file is over 10 MB. Take a smaller photo.');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${u.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await sb().storage.from('fin-receipts').upload(path, file, { contentType: file.type || undefined });
  if (error) throw new Error('Could not upload the receipt.');
  return path;
}
export async function openReceipt(path: string) {
  const { data } = await sb().storage.from('fin-receipts').createSignedUrl(path, 600);
  if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
}
/** Ask the AI to read a receipt. */
export async function readReceipt(path: string): Promise<{ amount: number | null; date: string | null; payee: string; description: string } | { error: string }> {
  const { data } = await sb().auth.getSession();
  const r = await fetch('/api/finance/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ path }) });
  return r.json().catch(() => ({ error: 'Could not read it.' }));
}
export const parseAmt = (v: string) => Number(String(v).replace(/[₦,\s]/g, ''));
