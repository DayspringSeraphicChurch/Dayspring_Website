-- Media team can ask for a transcript from the audio library ("📝 Transcribe"): inserts a 'pending' row.
-- Already applied 2026-12-24. Safe to run again.
drop policy if exists "team requests transcripts" on public.audio_transcripts;
create policy "team requests transcripts" on public.audio_transcripts for insert with check (public.has_access('sermons') and status = 'pending');
