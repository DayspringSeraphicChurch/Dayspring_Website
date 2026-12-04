// Small helper for asking Gemini to read a document and answer in a fixed JSON shape. Server only.
import { env } from './env';

export async function geminiJson<T>(parts: unknown[], schema: unknown, timeoutMs = 50_000): Promise<T | { error: string }> {
  const key = env('GEMINI_API_KEY');
  if (!key) return { error: 'The AI reader isn’t switched on (no Gemini key).' };
  const model = env('GEMINI_MODEL') || 'gemini-3.8-flash';
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(Math.max(5_000, timeoutMs - (Date.now() - started))),
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, maxOutputTokens: 65000, responseMimeType: 'application/json', responseSchema: schema } }),
    });
    // Google's AI is sometimes busy (503/429): wait and try again while there's time.
    if ((res.status === 503 || res.status === 429) && attempt < 3 && Date.now() - started < timeoutMs / 2) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    if (!res.ok) return { error: res.status === 503 || res.status === 429 ? 'The AI service is busy right now — it will try again later.' : `The AI could not read it (${res.status}).` };
    const j = await res.json();
    const text = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    return JSON.parse(text) as T;
  } catch (e) {
    return { error: (e as Error).name === 'TimeoutError' ? 'The AI took too long to answer.' : 'The AI could not read it.' };
  }
  }
}
