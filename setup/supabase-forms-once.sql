-- "One answer per person" on builder forms (2026-12-13): the server stores a cleaned phone number
-- (phone_key) and the database refuses a second answer with the same number to the same form.
alter table public.form_responses add column if not exists phone_key text;
create unique index if not exists form_responses_one_per_phone on public.form_responses (form_id, phone_key) where phone_key is not null;
