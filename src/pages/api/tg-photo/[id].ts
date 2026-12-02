// Picture attached to a Travailing Prayer excerpt, served from Telegram without exposing the bot's key.
import type { APIRoute } from 'astro';
import { db, telegram } from '../../../lib/server';
import { env } from '../../../lib/env';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const id = Number(params.id);
  const sb = db();
  if (!id || !sb) return new Response('Not found', { status: 404 });
  const { data: row } = await sb.from('prayer_excerpts').select('photo_file_id, hidden').eq('id', id).maybeSingle();
  if (!row?.photo_file_id || row.hidden) return new Response('Not found', { status: 404 });
  const file = await telegram('getFile', { file_id: row.photo_file_id });
  if (!file?.ok) return new Response('Unavailable', { status: 410 });
  const img = await fetch(`https://api.telegram.org/file/bot${env('TELEGRAM_BOT_TOKEN')}/${file.result.file_path}`);
  if (!img.ok) return new Response('Unavailable', { status: 502 });
  return new Response(img.body, { headers: { 'Content-Type': img.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } });
};
