-- Google Forms / Sheets ⇄ website. Run AFTER supabase-admin-roles.sql. Safe to run again.

-- ── First timers: keep every answer from the Google Form ────────────────────
alter table public.followup_people add column if not exists source      text not null default 'admin';   -- admin | form | sheet | evangelism
alter table public.followup_people add column if not exists external_id text;
alter table public.followup_people add column if not exists residency   text not null default '';        -- Resident / Visiting / Relocating
alter table public.followup_people add column if not exists occupation  text not null default '';
alter table public.followup_people add column if not exists saved_when  text not null default '';        -- When did you give your life to Christ?
alter table public.followup_people add column if not exists faith_stage text not null default '';        -- Where are you in your faith journey?
alter table public.followup_people add column if not exists heard_via   text not null default '';        -- How did you hear about us?
alter table public.followup_people add column if not exists membership  text not null default '';        -- Would you like to become a member? Yes / Maybe / Not yet
alter table public.followup_people add column if not exists stood_out   text not null default '';
alter table public.followup_people add column if not exists prayer      text not null default '';
create unique index if not exists followup_people_external on public.followup_people (external_id);

alter table public.followup_people drop constraint if exists followup_people_kind_check;
alter table public.followup_people add constraint followup_people_kind_check
  check (kind in ('first_timer', 'new_convert', 'returning', 'outreach', 'other'));

-- ── Foundational Class (and later other classes): applications from the Google Form ──
create table if not exists public.lms_applications (
  id            bigint generated always as identity primary key,
  external_id   text unique,
  course        text not null default 'foundational-class',
  applied_at    timestamptz not null default now(),
  full_name     text not null,
  phone         text not null default '',
  email         text not null default '',
  area          text not null default '',
  gender        text not null default '',
  answers       jsonb not null default '{}',        -- every other question → answer
  status        text not null default 'pending' check (status in ('pending', 'review', 'approved', 'waitlisted', 'rejected')),
  admission_no  text not null default '',
  reviewed_by   text not null default '',
  reviewed_at   timestamptz,
  user_id       uuid references auth.users (id) on delete set null,   -- their student-portal login, once approved
  note          text not null default '',
  source        text not null default 'form'
);
alter table public.lms_applications enable row level security;
drop policy if exists "learning team manages applications" on public.lms_applications;
create policy "learning team manages applications" on public.lms_applications for all
  using (public.has_access('learning')) with check (public.has_access('learning'));
grant select, insert, update, delete on public.lms_applications to authenticated;
grant all on public.lms_applications to service_role;

-- Records added by the Google Form keep the name "Google Form" as who entered them.
create or replace function public.stamp_who() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select coalesce(nullif(name, ''), email) into n from public.admin_staff where user_id = auth.uid();
  if tg_table_name = 'followup_notes' then
    new.by_user := auth.uid(); new.by_name := coalesce(n, new.by_name, '');
  else
    new.entered_by := auth.uid(); new.entered_name := coalesce(n, new.entered_name, '');
  end if;
  return new;
end $$;
