// Admin → Audio → Upload: step 1 gives the browser a one-time signed link to upload the file straight
// into Supabase Storage (bypassing Vercel's 4.5 MB request limit); step 2 adds it to the audio
// library and, if asked, announces it on the church Telegram channel. The archive job later moves
// the file to Internet Archive and frees the space.
import type { APIRoute } from 'astro';
import { db, isAdmin, json } from '../../../lib/server';
import { siteUrl } from '../../../lib/notify';
import { announceAudio } from '../../../lib/announce';

export const prerender = false;
const BUCKET = 'audio-uploads';
const MAX = 50 * 1024 * 1024;

export const POST: APIRoute = async ({ request, url }) => {
  if (!(await isAdmin(request, 'sermons'))) return json({ error: 'Not allowed' }, 403);
  const sb = db();
  if (!sb) return json({ error: 'Not set up' }, 503);
  const b = await request.json().catch(() => ({}));

  if (b.action === 'start') {
    const size = Number(b.size) || 0;
    if (!/^audio\//.test(String(b.mime ?? ''))) return json({ error: 'Please choose an audio file (MP3, M4A, OGG, WAV…).' }, 400);
    if (size > MAX) return json({ error: 'That file is over 50 MB. Send it to the Telegram bot instead (no size limit), or compress it.' }, 400);
    const ext = (String(b.name ?? '').match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? '.mp3').toLowerCase();
    const path = `uploads/${crypto.randomUUID()}${ext}`;
    const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) return json({ error: error?.message.includes('not found') ? 'Uploads aren’t switched on yet (run setup/supabase-audio-uploads.sql).' : 'Couldn’t start the upload.' }, 500);
    return json({ ok: true, bucket: BUCKET, path, token: data.token });
  }

  if (b.action === 'finish') {
    const path = String(b.path ?? '');
    if (!/^uploads\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(path)) return json({ error: 'Bad upload' }, 400);
    const title = String(b.title ?? '').trim().slice(0, 160);
    if (!title) return json({ error: 'Give it a title.' }, 400);
    const publicUrl = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    const posted = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date ?? '')) ? new Date(`${b.date}T12:00:00+01:00`).toISOString() : new Date().toISOString();
    const row = {
      file_id: '', file_unique: 'up:' + path.slice(8, 44), source: 'upload', title,
      performer: String(b.performer ?? '').trim().slice(0, 120) || null,
      caption: String(b.caption ?? '').trim().slice(0, 1000) || null,
      duration: Math.round(Number(b.duration) || 0) || null, size: Number(b.size) || null,
      mime: String(b.mime ?? '').slice(0, 60) || 'audio/mpeg', posted_at: posted, audio_url: publicUrl,
    };
    const { data, error } = await sb.from('audio_messages').insert(row).select('id,source,title,performer,caption,duration').single();
    if (error || !data) return json({ error: 'Saved the file but couldn’t add it to the library.' }, 500);
    const announced = b.announce ? await announceAudio(data, siteUrl(url.origin)) : false;
    return json({ ok: true, id: data.id, announced });
  }
  return json({ error: 'Unknown action' }, 400);
};
