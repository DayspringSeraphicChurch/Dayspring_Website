-- Discussion guides: how many times the AI corrected a guide from its notes. Safe to run again.
-- Run BEFORE deploying the page and job that use it. See to_correct() in scripts/transcribe_audio.py.
alter table public.audio_transcripts add column if not exists corrections int not null default 0;
