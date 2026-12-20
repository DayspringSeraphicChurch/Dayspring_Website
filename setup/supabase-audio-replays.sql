-- Audio library: where each audio came from, so Seraphmedia live-stream replays sit in their own
-- "Live replays" tab instead of mixing with the messages. Safe to run again.
alter table public.audio_messages add column if not exists source text not null default 'telegram'
  check (source in ('telegram', 'upload', 'replay'));
update public.audio_messages set source = 'upload' where file_unique like 'up:%' and source = 'telegram';
