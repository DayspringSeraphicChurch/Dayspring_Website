// Plays an audio message straight from Telegram without exposing the bot's key.
// Answers in pieces of up to 4 MB (HTTP range requests) so it stays within Vercel's free limits;
// browsers fetch the next piece as the audio plays and when you skip ahead.
// ?download=<file name> saves the whole file instead, through the browser's own downloads.
import type { APIRoute } from 'astro';
import { db, telegram } from '../../../lib/server';
import { env } from '../../../lib/env';

export const prerender = false;

const CHUNK = 4 * 1024 * 1024 - 64 * 1024;

/**
 * Where the browser can download a big sermon from. A link straight to archive.org plays instead of saving
 * (it is another website), so the file passes through /api/audio-file/… on our own address: a rewrite in
 * vercel.json, not a function, so long files aren't cut off and paused downloads can resume.
 * It must point at the archive.org server holding the file, which archive.org names in its redirect.
 */
async function downloadUrl(audioUrl: string, name: string): Promise<string> {
  const file = audioUrl.match(/^https:\/\/archive\.org\/download\/(.+)$/)?.[1];
  if (!file) {
    // Not archived yet: Supabase Storage saves the file under the name in ?download=.
    const u = new URL(audioUrl);
    if (u.hostname.endsWith('.supabase.co')) u.searchParams.set('download', name);
    return u.href;
  }
  try {
    const res = await fetch(audioUrl, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(8000) });
    const m = res.headers.get('location')?.match(/^https:\/\/([a-z0-9]+)\.(us|ca)\.archive\.org\/(\d+)\/items\/(dayspringsc-audio-[\w-]+)\/([^/?]+)$/);
    if (m) return `/api/audio-file/${m.slice(1).join('/')}/${encodeURIComponent(name)}`;
  } catch { /* use the slower address below */ }
  return `https://archive.org/cors/${file}`; // always saves, but slow and can't resume
}

export const GET: APIRoute = async ({ params, request, url }) => {
  const id = Number(params.id);
  const sb = db();
  if (!id || !sb) return new Response('Not found', { status: 404 });
  const { data: row } = await sb.from('audio_messages').select('file_id,size,mime,hidden,link,audio_url').eq('id', id).maybeSingle();
  if (!row || row.hidden) return new Response('Not found', { status: 404 });

  // Big sermons are copied to the church's Internet Archive account (see scripts/archive_audio.py).
  const saveAs = url.searchParams.get('download')?.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '').trim().slice(0, 100);
  if (row.audio_url) {
    const to = saveAs ? await downloadUrl(row.audio_url, saveAs) : row.audio_url;
    return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } });
  }

  const file = await telegram('getFile', { file_id: row.file_id });
  if (!file?.ok) {
    // Too big for bots (over 20 MB) or gone: send people to the post on Telegram.
    return row.link ? Response.redirect(row.link, 302) : new Response('Unavailable', { status: 410 });
  }
  const total: number = file.result.file_size ?? row.size;
  const m = request.headers.get('range')?.match(/bytes=(\d*)-(\d*)/);
  let start = m?.[1] ? Number(m[1]) : 0;
  let end = m?.[2] ? Number(m[2]) : total - 1;
  if (m && !m[1] && m[2]) { start = Math.max(0, total - Number(m[2])); end = total - 1; } // suffix range
  if (start >= total) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  end = Math.min(end, saveAs ? total - 1 : start + CHUNK - 1, total - 1);

  const upstream = await fetch(`https://api.telegram.org/file/bot${env('TELEGRAM_BOT_TOKEN')}/${file.result.file_path}`, { headers: { Range: `bytes=${start}-${end}` } });
  if (!upstream.ok) return new Response('Unavailable', { status: 502 });
  let body: BodyInit | null = upstream.body;
  if (upstream.status === 200) body = (await upstream.arrayBuffer()).slice(start, end + 1); // server ignored the range

  return new Response(body, {
    status: saveAs && !m ? 200 : 206,
    headers: {
      ...(saveAs ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(saveAs)}`, ETag: `"${params.id}-${total}"` } : {}),
      'Content-Type': row.mime || 'audio/mpeg',
      ...(saveAs && !m ? {} : { 'Content-Range': `bytes ${start}-${end}/${total}` }),
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=3600', // never cache byte ranges at the edge
    },
  });
};
