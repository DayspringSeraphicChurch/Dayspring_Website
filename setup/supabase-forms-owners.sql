-- "My forms": every team member can build forms and sees only the forms they made or that were shared
-- with them. People with full access, or with "All forms (oversight)" ticked, see every form.
-- Run after supabase-cms-forms.sql and supabase-signin-security.sql. Safe to run again.

-- 1. Who made each form, and who it is shared with. Forms made before this have no owner, so only
--    full access / oversight sees them until someone with that access shares them.
alter table public.forms add column if not exists created_by uuid default auth.uid() references auth.users (id) on delete set null;
alter table public.forms add column if not exists managers uuid[] not null default '{}';

-- 2. The rules. "is_team": any active, signed-in team member (same test as "Ask for money").
create or replace function public.is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_access('requests');
$$;

create or replace function public.can_form(p_created uuid, p_managers uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_access('forms')
      or (public.is_team() and (p_created = auth.uid() or auth.uid() = any (coalesce(p_managers, '{}'))));
$$;

drop policy if exists "anyone reads published forms" on public.forms;
create policy "anyone reads published forms" on public.forms for select
  using (published or public.can_form(created_by, managers));
drop policy if exists "forms team edits forms" on public.forms;
drop policy if exists "team adds forms" on public.forms;
create policy "team adds forms" on public.forms for insert
  with check (public.is_team() and (created_by = auth.uid() or public.has_access('forms')));
drop policy if exists "owners edit forms" on public.forms;
create policy "owners edit forms" on public.forms for update
  using (public.can_form(created_by, managers)) with check (public.can_form(created_by, managers) or public.has_access('forms'));
drop policy if exists "owners delete forms" on public.forms;
create policy "owners delete forms" on public.forms for delete
  using (public.has_access('forms') or (public.is_team() and created_by = auth.uid()));

-- Only the maker (or oversight) can change who a form is shared with, or who made it.
create or replace function public.forms_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- the website's server
  if (new.managers is distinct from old.managers or new.created_by is distinct from old.created_by)
     and not (public.has_access('forms') or old.created_by = auth.uid()) then
    raise exception 'Only the person who made this form can change who it is shared with.';
  end if;
  if new.created_by is distinct from old.created_by and not public.has_access('forms') then
    new.created_by := old.created_by;
  end if;
  return new;
end $$;
drop trigger if exists forms_guard on public.forms;
create trigger forms_guard before update on public.forms for each row execute function public.forms_guard();

-- Answers follow their form.
drop policy if exists "forms team reads answers" on public.form_responses;
create policy "forms team reads answers" on public.form_responses for select
  using (exists (select 1 from public.forms f where f.id = form_id and public.can_form(f.created_by, f.managers)));
drop policy if exists "forms team updates answers" on public.form_responses;
create policy "forms team updates answers" on public.form_responses for update
  using (exists (select 1 from public.forms f where f.id = form_id and public.can_form(f.created_by, f.managers)))
  with check (exists (select 1 from public.forms f where f.id = form_id and public.can_form(f.created_by, f.managers)));
drop policy if exists "forms team deletes answers" on public.form_responses;
create policy "forms team deletes answers" on public.form_responses for delete
  using (exists (select 1 from public.forms f where f.id = form_id and public.can_form(f.created_by, f.managers)));

-- 3. The team list for "Share with…": names and units only, for team members.
create or replace function public.team_directory() returns table (user_id uuid, name text, unit text, email text)
language sql stable security definer set search_path = public as $$
  select s.user_id, s.name, s.unit, s.email from public.admin_staff s
  where s.active and public.is_team() order by s.name;
$$;
revoke all on function public.team_directory() from public, anon;
grant execute on function public.team_directory() to authenticated;
revoke all on function public.can_form(uuid, uuid[]), public.is_team() from public;
grant execute on function public.can_form(uuid, uuid[]), public.is_team() to anon, authenticated;
revoke all on function public.forms_guard() from public, anon, authenticated;
