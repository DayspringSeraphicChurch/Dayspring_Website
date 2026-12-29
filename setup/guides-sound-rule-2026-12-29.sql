-- Run once, after the new sound rule is live. Sound now lowers a guide's rating only below 80%.
-- Guides whose only note was "Only about 80-92% could be heard" are rated again on the next runs. Nothing is published here.
update public.audio_transcripts
set updated_at = now(), rating = null, certainty = null, cleanliness = null, concerns = '[]'::jsonb, checked_at = null
where status = 'ready' and not held and rating <= 92
  and jsonb_array_length(concerns) = 1
  and concerns->0->>'about' = 'Recording'
  and substring(concerns->0->>'issue' from '([0-9]+)%')::int >= 80
returning audio_id;
