-- One-off: tidy live replays already added (remove Seraphmedia's "Listen on Seraphmedia" text and use
-- our own title). Safe to run again.
update public.audio_messages
set caption = null,
    title = case
      when title ~* '^Dayspring Seraphic Church, (Sunday|Tuesday|Thursday)'
        then regexp_replace(title, '^Dayspring Seraphic Church, (\w+), (\d+ \w+ \d{4}).*$', '\1 Service — \2')
      else title end
where source = 'replay';
