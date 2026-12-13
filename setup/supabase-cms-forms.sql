-- CMS stage 3 · form builder. Admin → Forms: build any form (fields, required, options), share it at
-- /forms/<slug>/ or place it on a page, and read the answers in admin (plus Telegram alert, Google Sheet
-- and e-mail copies). Run AFTER supabase-admin-roles.sql and supabase-cms-settings.sql. Safe to run again.

create table if not exists public.forms (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}$'),
  title       text not null check (char_length(title) between 2 and 120),
  intro       text not null default '' check (char_length(intro) <= 2000),
  -- [{ id, type, label, help, required, options[], placeholder }]
  fields      jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array'),
  -- { submit, success, alert, sheet, email, notify, closes_at, max_responses }
  settings    jsonb not null default '{}'::jsonb,
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

create table if not exists public.form_responses (
  id          uuid primary key default gen_random_uuid(),
  form_id     uuid not null references public.forms(id) on delete cascade,
  created_at  timestamptz not null default now(),
  -- { field_id: answer }   (answers to checkbox fields are arrays)
  data        jsonb not null default '{}'::jsonb,
  name        text not null default '',
  phone       text not null default '',
  email       text not null default '',
  status      text not null default 'new' check (status in ('new', 'done', 'archived')),
  note        text not null default '',
  page        text not null default ''
);
create index if not exists form_responses_form_idx on public.form_responses (form_id, created_at desc);

alter table public.forms enable row level security;
alter table public.form_responses enable row level security;

-- Anyone can read a published form (to fill it in); the forms team sees and edits all of them.
drop policy if exists "anyone reads published forms" on public.forms;
create policy "anyone reads published forms" on public.forms for select using (published or public.has_access('forms'));
drop policy if exists "forms team edits forms" on public.forms;
create policy "forms team edits forms" on public.forms for all using (public.has_access('forms')) with check (public.has_access('forms'));

-- Answers are added only by the website's server (service key) and read only by the forms team.
drop policy if exists "forms team reads answers" on public.form_responses;
create policy "forms team reads answers" on public.form_responses for select using (public.has_access('forms'));
drop policy if exists "forms team updates answers" on public.form_responses;
create policy "forms team updates answers" on public.form_responses for update using (public.has_access('forms')) with check (public.has_access('forms'));
drop policy if exists "forms team deletes answers" on public.form_responses;
create policy "forms team deletes answers" on public.form_responses for delete using (public.has_access('forms'));

grant select on public.forms to anon, authenticated;
grant insert, update, delete on public.forms to authenticated;
grant select, update, delete on public.form_responses to authenticated;
revoke all on public.form_responses from anon;
grant all on public.forms, public.form_responses to service_role;

drop trigger if exists cms_stamp on public.forms;
create trigger cms_stamp before insert or update on public.forms for each row execute function public.cms_stamp();

-- How many answers each form has (and how many are new), for the forms list.
create or replace function public.form_counts()
returns table (form_id uuid, total bigint, fresh bigint)
language sql stable security invoker set search_path = public as $$
  select form_id, count(*), count(*) filter (where status = 'new') from form_responses group by form_id;
$$;
grant execute on function public.form_counts() to authenticated;

-- Answers only come in through the website's server; nobody signs in to add them directly.
revoke insert on public.form_responses from authenticated, anon;
revoke insert, update, delete on public.forms from anon;
