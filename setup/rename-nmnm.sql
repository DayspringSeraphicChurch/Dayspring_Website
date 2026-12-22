-- Rename "Travailing Prayer" to "NMNM (New Morning New Mercy)" in saved data. Safe to run again.
-- 1) Site settings: the programme name (if it was ever saved in Admin → Site settings).
update public.site_settings
   set value = jsonb_set(value, '{name}', '"NMNM (New Morning New Mercy)"')
 where key = 'daily_prayer' and value->>'name' ilike '%travail%';
-- 2) Audio library titles like "Travailing Prayer — Wed, 2 Dec 2026".
update public.audio_messages
   set title = regexp_replace(title, 'travailing prayer', 'NMNM (New Morning New Mercy)', 'i')
 where title ilike '%travailing prayer%';
