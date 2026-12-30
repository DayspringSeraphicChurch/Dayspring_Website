-- One-off, 30 Dec 2026: "home cell" becomes "cluster" in the discussion guides already written. Nothing else in them changes.
update public.audio_transcripts t set guide = x.new::jsonb
from (select audio_id, regexp_replace(regexp_replace(regexp_replace(regexp_replace(guide::text,
        'Home[ -]?Cells', 'Clusters', 'g'), 'home[ -]?cells', 'clusters', 'gi'), 'Home[ -]?Cell', 'Cluster', 'g'), 'home[ -]?cell', 'cluster', 'gi') as new
      from public.audio_transcripts where guide::text ~* 'home[ -]?cell') x
where x.audio_id = t.audio_id;
select count(*) as left_over from public.audio_transcripts where guide::text ~* 'home[ -]?cell';
