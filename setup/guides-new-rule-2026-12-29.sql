-- One-off, 29 Dec 2026: guides only for special services and series from January 2025 (Samuel's rule).
-- Empties the Failed list. Nothing is deleted: drafts that fall outside move to "Not published" and can be brought back.
-- Run after setup/supabase-guide-ratings.sql and once the new job is on main.
begin;
-- Sorted by title on 28 Dec 2026: outside the rule, or older than January 2025 (268-273).
update public.audio_transcripts set status = 'skipped', error = 'outside the guide rule', updated_at = now()
where status in ('failed', 'ready') and audio_id in (
  268,269,270,271,272,273,
  14,20,31,32,63,66,86,95,122,130,145,155,158,199,200,202,208,212,219,221,227,231,236,239,242,290,302,307,317,320,324,329,331,352,354,
  3,11,16,33,61,67,71,74,75,121,125,126,127,128,137,140,244,247,250,254,255,257,261,262,263,289,299,305,306,309,322,328,330,335,359,363,366);
-- The Big Picture parts 3-8 and 12 were uploaded twice: one guide each.
update public.audio_transcripts t set status = 'skipped', error = 'uploaded twice: same recording as #' || d.keep, updated_at = now()
from (values (38,2),(39,4),(40,6),(41,8),(42,12),(43,15),(34,30)) d(copy, keep)
where t.audio_id = d.copy and t.status = 'failed';
-- Everything else that failed goes back in the queue; uploads made since then are sorted by the job itself.
delete from public.audio_transcripts where status = 'failed' and audio_id > 391;
update public.audio_transcripts set status = 'pending', error = 'back in the queue', tries = 0, retry_at = null, updated_at = now() where status = 'failed';
update public.audio_transcripts set held = true where status = 'ready' and audio_id > 391;
commit;
select status, error, count(*) from public.audio_transcripts group by 1, 2 order by 1, 3 desc;
