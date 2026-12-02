// Plays an audio message straight from Telegram without exposing the bot's key.
// Answers in pieces of up to 4 MB (HTTP range requests) so it stays within Vercel's free limits;
// browsers fetch the next piece as the audio plays and when you skip ahead.
import type { APIRoute } from 'astro';
import { db, telegram } from '../../../lib/server';
import { env } from '../../../lib/env';

export const prerender = false;

const CHUNK = 4 * 1024 * 1024 - 64 * 1024;

export const GET: APIRoute = async ({ params, request }) => {
  const id = Number(params.id);
  const sb = db();
  if (!id || !sb) return new Response('Not found', { status: 404 });
  const { data: row } = await sb.from('audio_messages').select('file_id,size,mime,hidden,link,audio_url').eq('id', id).maybeSingle();
  if (!row || row.hidden) return new Response('Not found', { status: 404 });

  // Big sermons are copied to the church's Internet Archive account (see scripts/archive_audio.py).
  if (row.audio_url) return Response.redirect(row.audio_url, 302);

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
  end = Math.min(end, start + CHUNK - 1, total - 1);

  const upstream = await fetch(`https://api.telegram.org/file/bot${env('TELEGRAM_BOT_TOKEN')}/${file.result.file_path}`, { headers: { Range: `bytes=${start}-${end}` } });
  if (!upstream.ok) return new Response('Unavailable', { status: 502 });
  let body: BodyInit | null = upstream.body;
  if (upstream.status === 200) body = (await upstream.arrayBuffer()).slice(start, end + 1); // server ignored the range

  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': row.mime || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=3600', // never cache byte ranges at the edge
    },
  });
};
