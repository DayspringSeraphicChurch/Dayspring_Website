// Sends an email from the church Gmail through the forms Apps Script (kind "mail"), guarded by the
// same SECRET as the Sheets sync. Server only. Returns true when the script accepted it.
import { env } from './env';

export async function sendMail(to: string, subject: string, html: string, text: string) {
  const script = env('PUBLIC_FORMS_URL');
  const secret = env('SHEETS_SYNC_SECRET');
  if (!script || !secret || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return false;
  const res = await fetch(script, { method: 'POST', body: new URLSearchParams({ kind: 'mail', secret, to, subject, html, text }) }).catch(() => null);
  const out = res ? await res.json().catch(() => null) : null;
  return !!out?.ok;
}
