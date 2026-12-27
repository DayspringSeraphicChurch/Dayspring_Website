-- Live replays: remember the name the website chose, so that when a stream restarts the pieces can be
-- named Part 1, Part 2 … without ever changing a name the media team typed. Safe to run again.
alter table public.audio_messages add column if not exists auto_title text;
