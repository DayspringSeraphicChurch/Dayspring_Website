// Shared bits for the Finance office and the Requests page: types, categories, loading and balances.
import { supabase } from './chat';

export * from '../lib/finmath';
import { num, type Account, type Fund, type Tx, type ServiceEntry, type Move } from '../lib/finmath';

export const sb = () => supabase()!;

/** All rows of a table (pages of 1000). */
export async function all<T>(table: string, build?: (q: any) => any): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    let q = sb().from(table).select('*');
    if (build) q = build(q);
    const { data, error } = await q.range(i, i + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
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
/** Tell the right people on Telegram (fire and forget). */
export async function notify(event: 'new' | 'decided' | 'paid' | 'retired', id: number) {
  try {
    const { data } = await sb().auth.getSession();
    await fetch('/api/finance/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ event, id }) });
  } catch {}
}
export const parseAmt = (v: string) => Number(String(v).replace(/[₦,\s]/g, ''));
