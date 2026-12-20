-- Audio library: where each audio came from, so Seraphmedia live-stream replays sit in their own
-- "Live replays" tab instead of mixing with the messages. Safe to run again.
alter table public.audio_messages add column if not exists source text not null default 'telegram'
  check (source in ('telegram', 'upload', 'replay'));
update public.audio_messages set source = 'upload' where file_unique like 'up:%' and source = 'telegram';

-- Live replays are kept 45 days. Five days before, the media team is asked on Telegram whether to
-- keep one for good ("keep") or let it go; "warned_at" stops the question being sent twice.
alter table public.audio_messages add column if not exists keep boolean not null default false;
alter table public.audio_messages add column if not exists warned_at timestamptz;
