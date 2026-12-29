-- One-off, 29 Dec 2026, after the "Is it a message?" section is live.
begin;
-- Left out only by the old 2 h 30 min limit, and within the new one of 3 h 20 min: into the queue, by date.
update public.audio_transcripts set status = 'pending', error = 'back in the queue', tries = 0, retry_at = null, updated_at = now()
where status = 'skipped' and error = 'longer than limit' and not held and audio_id in (308,35,253,323,56,81,355,49,332,327,1);
-- Recordings that may not be messages: the team decides.
update public.audio_transcripts t set status = 'skipped', error = 'unsure: ' || d.why, updated_at = now()
from (values
  (356, 'longer than 3 hours 20 minutes'), (195, 'longer than 3 hours 20 minutes'), (281, 'longer than 3 hours 20 minutes'), (249, 'longer than 3 hours 20 minutes'),
  (222, 'longer than 4 hours, so it must be split before the AI can listen'), (223, 'longer than 4 hours, so it must be split before the AI can listen'),
  (224, 'longer than 4 hours, so it must be split before the AI can listen'), (225, 'longer than 4 hours, so it must be split before the AI can listen'),
  (287, 'shorter than 10 minutes'), (108, 'shorter than 10 minutes'), (110, 'shorter than 10 minutes'), (349, 'shorter than 10 minutes'),
  (109, 'shorter than 10 minutes'), (99, 'shorter than 10 minutes'), (111, 'shorter than 10 minutes'),
  (212, 'unit presentation'), (219, 'unit presentation'), (221, 'unit presentation'),
  (122, 'the title does not say what it is'), (320, 'the title does not say what it is'), (352, 'the title does not say what it is'),
  (158, 'may be a prayer, not a message'), (28, 'the title sounds like a song'), (375, 'the title sounds like a song')
) d(id, why)
where t.audio_id = d.id and t.guide is null and not t.held and t.status in ('pending', 'skipped')
  and t.error in ('back in the queue', 'longer than limit', 'outside the guide rule', 'song, not a sermon');
commit;
select status, left(error, 60) as error, count(*) from public.audio_transcripts where error like 'unsure:%' or status = 'pending' group by 1, 2 order by 1, 2;
