-- Audio uploads from the admin portal (for later use): a public storage bucket the browser uploads
-- into directly (with a one-time signed link from the website, so Vercel's 4.5 MB limit doesn't
-- apply). The archive job then copies each file to Internet Archive and deletes it here, so the
-- free 1 GB stays mostly empty. Safe to run again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio-uploads', 'audio-uploads', true, 52428800,
        array['audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/m4a','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/amr','audio/flac','audio/webm'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
