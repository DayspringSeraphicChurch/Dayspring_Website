// Reads a receipt photo (already uploaded to the private fin-receipts bucket) with Gemini and
// returns what it says, so people don't have to type it. The AI key stays on the server.
import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { json } from '../../../lib/server';
import { env } from '../../../lib/env';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const url = env('PUBLIC_SUPABASE_URL'), anon = env('PUBLIC_SUPABASE_ANON_KEY'), key = env('GEMINI_API_KEY');
  if (!token || !url || !anon) return json({ error: 'Please sign in.' }, 401);
  if (!key) return json({ error: 'Receipt reading isn’t switched on (no Gemini key).' }, 400);
  const body = await request.json().catch(() => ({}));
  const path = String(body.path ?? '');
  if (!path) return json({ error: 'No receipt' }, 400);

  // Download as the signed-in person: they can only read receipts they're allowed to see.
  const sb = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: file, error } = await sb.storage.from('fin-receipts').download(path);
  if (error || !file) return json({ error: 'Could not open the receipt.' }, 404);
  if (file.size > 8 * 1024 * 1024) return json({ error: 'Receipt is too large to read.' }, 400);
  const mime = file.type || (path.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const data = Buffer.from(await file.arrayBuffer()).toString('base64');

  const model = env('GEMINI_MODEL') || 'gemini-3.8-flash';
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        contents: [{ parts: [
          { inlineData: { mimeType: mime, data } },
          { text: 'This is a receipt, invoice or bank transfer slip from Nigeria (amounts in Naira). Give the TOTAL amount paid as a plain number, the date as YYYY-MM-DD if visible, who was paid (shop or person), and a short plain description of what was bought (max 12 words). If something is not visible, leave it empty.' },
        ] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { amount: { type: 'NUMBER' }, date: { type: 'STRING' }, payee: { type: 'STRING' }, description: { type: 'STRING' } }, required: ['amount', 'description'] } },
      }),
    });
    if (!res.ok) return json({ error: 'The AI could not read it. Please type it in.' }, 502);
    const j = await res.json();
    const out = JSON.parse(j?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null') ?? {};
    return json({
      amount: Number(out.amount) > 0 ? Math.round(Number(out.amount) * 100) / 100 : null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(out.date ?? '') ? out.date : null,
      payee: String(out.payee ?? '').slice(0, 120),
      description: String(out.description ?? '').slice(0, 200),
    });
  } catch {
    return json({ error: 'The AI took too long. Please type it in.' }, 504);
  }
};
