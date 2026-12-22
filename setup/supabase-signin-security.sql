-- Sign-in log, wrong-password lockout and two-step sign-in (2026-12-13). See README.
-- Safe to run again.
create table if not exists public.auth_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  user_id uuid,
  email text not null,
  kind text not null check (kind in ('fail','signin','locked','mfa_fail','signout_idle')),
  ip text, ua text, device text
);
create index if not exists auth_events_email_time on public.auth_events (lower(email), created_at desc);
alter table public.auth_events enable row level security;
revoke all on public.auth_events from anon, authenticated;
grant select on public.auth_events to authenticated;
drop policy if exists "owners read" on public.auth_events;
create policy "owners read" on public.auth_events for select to authenticated
  using (exists (select 1 from public.admin_staff s where s.user_id = auth.uid() and s.active and s.role = 'owner'));

create or replace function public.signin_locked(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 5 from public.auth_events e
  where lower(e.email) = lower(p_email) and e.kind = 'fail' and e.created_at > now() - interval '15 minutes'
    and e.created_at > greatest(
      coalesce((select max(created_at) from public.auth_events g where lower(g.email) = lower(p_email) and g.kind = 'signin'), '-infinity'::timestamptz),
      -- a password-reset or sign-in link also clears the lock (it sets last_sign_in_at)
      coalesce((select u.last_sign_in_at from auth.users u where lower(u.email) = lower(p_email)), '-infinity'::timestamptz))
$$;
revoke execute on function public.signin_locked(text) from public, anon, authenticated;

create or replace function public.staff_gate() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'))
     and not public.signin_locked(coalesce(auth.jwt() ->> 'email', ''))
$$;
grant execute on function public.staff_gate() to anon, authenticated;

create or replace function public.has_access(p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff
                 where user_id = auth.uid() and active
                   and (role = 'owner' or p_section = 'requests' or p_section = any (sections)))
     and public.staff_gate();
$$;
create or replace function public.can_branch(p_branch text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff
                 where user_id = auth.uid() and active
                   and (role = 'owner' or cardinality(branches) = 0 or p_branch = any (branches)))
     and public.staff_gate();
$$;
create or replace function public.is_chat_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_staff where user_id = auth.uid() and active and role = 'owner')
     and public.staff_gate();
$$;

create or replace function public.my_access() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare r public.admin_staff; has_mfa boolean; aal text;
begin
  select * into r from public.admin_staff where user_id = auth.uid() and active;
  if not found then return null; end if;
  has_mfa := exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
  aal := coalesce(auth.jwt() ->> 'aal', 'aal1');
  if public.signin_locked(coalesce(auth.jwt() ->> 'email', '')) then return jsonb_build_object('locked', true); end if;
  if has_mfa and aal <> 'aal2' then return jsonb_build_object('mfa', 'verify', 'name', r.name, 'email', r.email); end if;
  update public.admin_staff set last_seen = now() where user_id = auth.uid();
  return jsonb_build_object('name', r.name, 'email', r.email, 'role', r.role, 'owner', r.role = 'owner',
                            'sections', to_jsonb(r.sections), 'branches', to_jsonb(r.branches), 'unit', r.unit,
                            'mfa', case when has_mfa then 'on' else 'off' end);
end $$;
