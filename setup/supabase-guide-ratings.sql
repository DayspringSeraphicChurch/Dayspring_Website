-- Discussion guides: rating, notes for the team, and automatic retries. Safe to run again.
-- Run BEFORE deploying the page and job that use it. See scripts/transcribe_audio.py.
alter table public.audio_transcripts
  add column if not exists rating int check (rating between 0 and 100),       -- the lower of the two below
  add column if not exists certainty int,
  add column if not exists cleanliness int,
  add column if not exists concerns jsonb not null default '[]',              -- [{about, issue}]
  add column if not exists checked_at timestamptz,
  add column if not exists held boolean not null default false,               -- the team wants to publish it themselves
  add column if not exists tries int not null default 0,
  add column if not exists retry_at timestamptz;                              -- not before this time
-- Visitors read published guides, but not the team's notes, errors or ratings.
revoke select on public.audio_transcripts from anon;
grant select (audio_id, status, guide, summary, key_points, scriptures, topics, created_at, updated_at) on public.audio_transcripts to anon;
