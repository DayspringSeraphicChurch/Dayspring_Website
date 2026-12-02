-- Move the four testimonies from the old website into the testimonies list, so they can be
-- edited, hidden or deleted from /testimonies/admin like any other. Run once.
grant delete on public.testimonies to authenticated;
insert into public.testimonies (category, name, country, body, visibility, display_name, status, featured, created_at)
select * from (values
  ('Miraculous Healing', 'Atanda Margaret Omolara', 'Nigeria', 'I am grateful to God for the salvation of my soul, the gift of Dayspring Seraphic Church. I am also grateful for sound and perfect health, for divine healing. I also want to thank him for supernatural provision. May his name be praised for ever. Amen!', 'public', 'full', 'approved', true, '2025-01-01'::timestamptz),
  ('Marriage / Wedding', 'Funmilayo Ayeni', 'Nigeria', 'I bless the name of God for the fulfilment of his word over my life. He gave me his word on marital settlement during Camp Nehemiah 2025 even when there was no relationship commitment anywhere, and his word was made perfect and a reality in July 2026. The devil pulled his strings through fear, anxiety, doubt and confusion, but God''s word remains YES and AMEN. Glory to God!', 'public', 'full', 'approved', false, '2025-01-01'::timestamptz),
  ('Miraculous Healing', 'Suru Rachel', 'Nigeria', 'I want to thank God over my life. Last week I was very ill but the Lord healed me. I''m hale and healthy!', 'public', 'full', 'approved', false, '2025-01-01'::timestamptz),
  ('Divine Intervention', 'Josephine Olarinde', 'Nigeria', 'I want to thank God for being intentional about my life. I want to appreciate him for preservation and sustenance, and for the success he gave me in my exams. May he alone be glorified, in Jesus’ name.', 'public', 'full', 'approved', false, '2025-01-01'::timestamptz)
) v(category, name, country, body, visibility, display_name, status, featured, created_at)
where not exists (select 1 from public.testimonies t where t.name = v.name and t.body = v.body);
