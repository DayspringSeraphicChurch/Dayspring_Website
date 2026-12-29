-- One-off, 29 Dec 2026: single messages and Bible studies from January 2025 get guides too (Samuel's decision).
-- Brings back the 36 set aside only for being single: drafts are rated, the rest go in the queue. Nothing is published here.
update public.audio_transcripts
set status = case when guide is null then 'pending' else 'ready' end,
    error = case when guide is null then 'back in the queue' end,
    rating = null, certainty = null, cleanliness = null, concerns = '[]'::jsonb, checked_at = null,
    corrections = 0, tries = 0, retry_at = null, updated_at = now()
where status = 'skipped' and error = 'outside the guide rule' and not held and audio_id in (
  3,11,20,31,32,33,61,66,71,74,86,126,158,200,202,242,244,247,250,255,257,261,262,289,290,299,302,305,306,309,317,322,329,331,352,366)
returning audio_id, status;
