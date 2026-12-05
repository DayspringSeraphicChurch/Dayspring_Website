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

/** "Other" in a category list: shows a box to type what it was, and gives back the typed name. */
export const isOther = (v: string) => /^other( income)?$/i.test(v.trim());
export function wireOther(sel: HTMLSelectElement) {
  let box = sel.parentElement?.querySelector<HTMLInputElement>('input[data-other-box]');
  if (!box) {
    box = Object.assign(document.createElement('input'), { maxLength: 60, placeholder: 'Type what it was', className: 'other-box' });
    box.dataset.otherBox = '';
    sel.after(box);
    sel.addEventListener('change', () => syncOther(sel));
  }
  syncOther(sel);
  return box;
}
export function syncOther(sel: HTMLSelectElement) {
  const box = sel.parentElement?.querySelector<HTMLInputElement>('input[data-other-box]');
  if (!box) return;
  const on = isOther(sel.value);
  box.hidden = !on; box.required = on;
  if (on) box.focus(); else box.value = '';
}
/** The category to save: the typed name when "Other" was chosen. Empty string if Other was chosen but nothing typed. */
export function catValue(sel: HTMLSelectElement) {
  if (!isOther(sel.value)) return sel.value;
  const t = sel.parentElement?.querySelector<HTMLInputElement>('input[data-other-box]')?.value.trim() ?? '';
  return t;
}
/** Show a saved category; one that isn't in the list is shown as Other + its name. */
export function setCat(sel: HTMLSelectElement, v: string) {
  const known = [...sel.options].some((o) => o.value === v);
  const other = [...sel.options].find((o) => isOther(o.value));
  sel.value = known || !other ? v : other.value;
  const box = wireOther(sel);
  if (!known && other) { box.hidden = false; box.required = true; box.value = v; }
}
