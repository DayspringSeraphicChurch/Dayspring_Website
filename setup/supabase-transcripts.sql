-- Sermon transcripts (uploaded messages only, never live replays). Made by the GitHub job
-- scripts/transcribe_audio.py with Gemini; checked in Admin → Transcripts before the public sees them.
-- Safe to run again.
create table if not exists public.audio_transcripts (
  audio_id bigint primary key references public.audio_messages(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','ready','approved','failed','skipped')),
  transcript text,
  summary text,
  key_points jsonb not null default '[]',
  scriptures jsonb not null default '[]',
  topics jsonb not null default '[]',
  error text,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid
);
alter table public.audio_transcripts enable row level security;
-- Visitors see a transcript only once the team approves it; the Sermons team sees and edits all.
drop policy if exists "public reads approved transcripts" on public.audio_transcripts;
create policy "public reads approved transcripts" on public.audio_transcripts for select using (status = 'approved' or public.has_access('sermons'));
drop policy if exists "team edits transcripts" on public.audio_transcripts;
create policy "team edits transcripts" on public.audio_transcripts for update using (public.has_access('sermons')) with check (public.has_access('sermons'));
drop policy if exists "team deletes transcripts" on public.audio_transcripts;
create policy "team deletes transcripts" on public.audio_transcripts for delete using (public.has_access('sermons'));
create index if not exists audio_transcripts_status on public.audio_transcripts(status);
