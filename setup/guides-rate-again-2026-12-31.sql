-- One-off, 31 Dec 2026: guides whose summary or scriptures were counted "not found" only because the check left them out. Rate them again.
update public.audio_transcripts set rating = null, certainty = null, cleanliness = null, concerns = '[]', corrections = 0, checked_at = null, tries = 0, retry_at = null, updated_at = now()
where status = 'ready' and not held and rating is not null and checked_at > '2026-12-30 09:00+00' and concerns @> '[{"about": "Summary, paragraph 1"}]'
  and concerns::text like '%"Scripture: %' and concerns::text like '%Not found in the recording.%'
returning audio_id;
