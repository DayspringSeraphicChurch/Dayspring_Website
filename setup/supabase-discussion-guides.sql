-- Discussion guides for uploaded audio (replace full transcripts). Applied 2026-12-24. Safe to run again.
alter table public.audio_transcripts add column if not exists guide jsonb;
-- Old full transcripts are no longer used: requeue the real messages, drop the text.
update public.audio_transcripts set transcript = null where transcript is not null;
