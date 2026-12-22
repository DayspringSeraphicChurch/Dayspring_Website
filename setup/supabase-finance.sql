-- ════════════════════════════════════════════════════════════════════════════
-- Dayspring Finance: accounts, funds & projects, department requests → pastor's
-- approval → payment → receipts, budgets, pledges, payroll, bank reconciliation.
-- Run AFTER supabase-admin-roles.sql. Safe to run again.
--
-- Access sections (ticked in Admin → Team & access):
--   finance   Finance office — records money in/out, pays approved requests, everything below
--   approve   Approves requests (the Pastor). Can see the finance overview and statements.
--   requests  Department heads — ask for money for their unit and account for it with receipts
-- People with full access can do all three.
--
-- Branches: every account belongs to Central (Laibuga House) or Oke-Aro. Someone whose access is limited
-- to Oke-Aro (Team & access → branch) only sees Oke-Aro accounts, money and requests; Central sees both.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.fin_office()  returns boolean language sql stable security definer set search_path = public as $$ select public.has_access('finance') $$;
create or replace function public.fin_viewer()  returns boolean language sql stable security definer set search_path = public as $$ select public.has_access('finance') or public.has_access('approve') $$;
create or replace function public.fin_approver() returns boolean language sql stable security definer set search_path = public as $$ select public.is_chat_admin() or public.has_access('approve') $$;
grant execute on function public.fin_office(), public.fin_viewer(), public.fin_approver() to authenticated;

-- ── Where money is kept ─────────────────────────────────────────────────────
create table if not exists public.fin_accounts (
  id              bigint generated always as identity primary key,
  name            text not null,
  kind            text not null default 'bank' check (kind in ('bank', 'cash', 'other')),
  bank            text not null default '',
  number          text not null default '',
  opening_balance numeric(14, 2) not null default 0,
  opening_date    date not null default date_trunc('year', current_date)::date,
  receives        text not null default '' check (receives in ('', 'cash', 'transfer')),  -- default home for service income paid this way
  branch          text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro')),
  active          boolean not null default true,
  sort            int not null default 0
);
alter table public.fin_accounts add column if not exists branch text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro'));

-- ── What money is for (General fund, Building, Camp Nehemiah…) ───────────────
create table if not exists public.fin_funds (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  kind        text not null default 'project' check (kind in ('general', 'project', 'welfare', 'other')),
  description text not null default '',
  target      numeric(14, 2),               -- for projects: how much is needed
  deadline    date,
  active      boolean not null default true,
  sort        int not null default 0
);
-- ── Departments / units that ask for money ───────────────────────────────────
create table if not exists public.fin_units (
  id     bigint generated always as identity primary key,
  name   text not null unique,
  active boolean not null default true
);

-- ── Every naira in or out (besides service income recorded under Treasury) ──
create table if not exists public.fin_tx (
  id            bigint generated always as identity primary key,
  day           date not null,
  kind          text not null check (kind in ('in', 'out', 'transfer')),
  account_id    bigint not null references public.fin_accounts (id),
  to_account_id bigint references public.fin_accounts (id),            -- transfers only
  fund_id       bigint references public.fin_funds (id),
  unit_id       bigint references public.fin_units (id),
  category      text not null default '',
  amount        numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  who           text not null default '',          -- paid to / received from
  description   text not null default '' check (char_length(description) <= 1000),
  reference     text not null default '',          -- cheque / transfer ref
  request_id    bigint,
  pledge_id     bigint,
  payroll_id    bigint,
  receipt_path  text,
  reconciled    boolean not null default false,
  branch        text not null default 'laibuga',   -- filled from the account
  to_branch     text,
  entered_by    uuid default auth.uid(),
  entered_name  text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists fin_tx_day on public.fin_tx (day desc);
alter table public.fin_tx add column if not exists branch text not null default 'laibuga';
alter table public.fin_tx add column if not exists to_branch text;
create or replace function public.fin_tx_branch() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select branch into new.branch from public.fin_accounts where id = new.account_id;
  new.to_branch := (select branch from public.fin_accounts where id = new.to_account_id);
  return new;
end $$;
drop trigger if exists fin_tx_branch on public.fin_tx;
create trigger fin_tx_branch before insert or update on public.fin_tx for each row execute function public.fin_tx_branch();

-- Service income (Treasury) can say which account it went into.
alter table public.fin_entries add column if not exists account_id bigint references public.fin_accounts (id);
alter table public.fin_entries add column if not exists fund_id bigint references public.fin_funds (id);
alter table public.fin_entries add column if not exists reconciled boolean not null default false;
-- The finance office and the Pastor can see service income; the finance office can tick it off on the bank statement.
drop policy if exists "finance reads service income" on public.fin_entries;
create policy "finance reads service income" on public.fin_entries for select using (public.fin_viewer() and public.can_branch(branch));
drop policy if exists "finance files service income" on public.fin_entries;
create policy "finance files service income" on public.fin_entries for update using (public.fin_office() and public.can_branch(branch)) with check (public.fin_office() and public.can_branch(branch));

-- ── Requests from departments ───────────────────────────────────────────────
create table if not exists public.fin_requests (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  unit_id       bigint references public.fin_units (id),
  unit_other    text not null default '',
  branch        text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro')),
  requested_by  uuid not null default auth.uid(),
  requester     text not null default '',
  title         text not null check (char_length(title) between 3 and 160),
  purpose       text not null default '' check (char_length(purpose) <= 3000),
  items         jsonb not null default '[]',     -- [{item, qty, cost}]
  amount        numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  needed_by     date,
  fund_id       bigint references public.fin_funds (id),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'paid', 'retired', 'closed', 'cancelled')),
  approved_amount numeric(14, 2),
  decided_by    text not null default '',
  decided_at    timestamptz,
  decision_note text not null default '',
  paid_amount   numeric(14, 2),
  paid_at       date,
  paid_by       text not null default '',
  pay_tx_id     bigint,
  closed_note   text not null default ''
);
create index if not exists fin_requests_status on public.fin_requests (status);
alter table public.fin_requests add column if not exists unit_other text not null default '';
alter table public.fin_requests add column if not exists branch text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro'));

-- How the money was spent (receipts)
create table if not exists public.fin_retirements (
  id           bigint generated always as identity primary key,
  request_id   bigint not null references public.fin_requests (id) on delete cascade,
  day          date not null default current_date,
  description  text not null check (char_length(description) between 1 and 300),
  amount       numeric(14, 2) not null check (amount >= 0),
  receipt_path text,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);

-- ── Budgets: how much each unit may spend in a year ─────────────────────────
create table if not exists public.fin_budgets (
  id       bigint generated always as identity primary key,
  year     int not null,
  unit_id  bigint references public.fin_units (id) on delete cascade,
  category text not null default '',                  -- '' = whole unit
  amount   numeric(14, 2) not null check (amount >= 0),
  note     text not null default '',
  unique (year, unit_id, category)
);

-- ── Pledges towards projects ────────────────────────────────────────────────
create table if not exists public.fin_pledges (
  id         bigint generated always as identity primary key,
  fund_id    bigint not null references public.fin_funds (id),
  name       text not null,
  phone      text not null default '',
  amount     numeric(14, 2) not null check (amount > 0),
  pledged_on date not null default current_date,
  due_date   date,
  note       text not null default '',
  created_at timestamptz not null default now()
);

-- ── Payroll / stipends ──────────────────────────────────────────────────────
create table if not exists public.fin_payees (
  id        bigint generated always as identity primary key,
  name      text not null,
  role      text not null default '',
  unit_id   bigint references public.fin_units (id),
  monthly   numeric(14, 2) not null default 0,
  bank      text not null default '',
  account_no text not null default '',
  phone     text not null default '',
  active    boolean not null default true,
  branch    text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro'))
);
alter table public.fin_payees add column if not exists branch text not null default 'laibuga' check (branch in ('laibuga', 'oke-aro'));

-- ── Monthly report a branch sends to Central ────────────────────────────────
create table if not exists public.fin_branch_reports (
  id           bigint generated always as identity primary key,
  branch       text not null check (branch in ('laibuga', 'oke-aro')),
  month        text not null,                       -- 2026-11
  totals       jsonb not null default '{}',         -- snapshot: money in/out by category, balances
  note         text not null default '',
  submitted_by text not null default '',
  submitted_at timestamptz not null default now(),
  status       text not null default 'submitted' check (status in ('submitted', 'received', 'query')),
  reviewed_by  text not null default '',
  reviewed_at  timestamptz,
  review_note  text not null default '',
  unique (branch, month)
);
alter table public.fin_branch_reports enable row level security;

-- Telegram ID for alerts (requests to approve, money paid…)
alter table public.admin_staff add column if not exists telegram_id text not null default '';

-- ── Bank reconciliation: the balance on the bank statement at month end ─────
create table if not exists public.fin_recon (
  id                bigint generated always as identity primary key,
  account_id        bigint not null references public.fin_accounts (id) on delete cascade,
  month             text not null,                     -- 2026-11
  statement_balance numeric(14, 2) not null,
  note              text not null default '',
  done_by           text not null default '',
  done_at           timestamptz not null default now(),
  unique (account_id, month)
);

-- ── Who can see / change what ───────────────────────────────────────────────
alter table public.fin_accounts    enable row level security;
alter table public.fin_funds       enable row level security;
alter table public.fin_units       enable row level security;
alter table public.fin_tx          enable row level security;
alter table public.fin_requests    enable row level security;
alter table public.fin_retirements enable row level security;
alter table public.fin_budgets     enable row level security;
alter table public.fin_pledges     enable row level security;
alter table public.fin_payees      enable row level security;
alter table public.fin_recon       enable row level security;

do $$ declare t text; begin
  foreach t in array array['fin_funds', 'fin_budgets', 'fin_pledges'] loop
    execute format('drop policy if exists "finance reads" on public.%I', t);
    execute format('create policy "finance reads" on public.%I for select using (public.fin_viewer())', t);
    execute format('drop policy if exists "finance writes" on public.%I', t);
    execute format('create policy "finance writes" on public.%I for all using (public.fin_office()) with check (public.fin_office())', t);
  end loop;
end $$;
-- Branch-aware: Oke-Aro's finance person sees only Oke-Aro; Central sees both.
drop policy if exists "finance reads" on public.fin_accounts;
create policy "finance reads" on public.fin_accounts for select using (public.fin_viewer() and public.can_branch(branch));
drop policy if exists "finance writes" on public.fin_accounts;
create policy "finance writes" on public.fin_accounts for all using (public.fin_office() and public.can_branch(branch)) with check (public.fin_office() and public.can_branch(branch));
drop policy if exists "finance reads" on public.fin_tx;
create policy "finance reads" on public.fin_tx for select using (public.fin_viewer() and (public.can_branch(branch) or public.can_branch(coalesce(to_branch, branch))));
drop policy if exists "finance writes" on public.fin_tx;
create policy "finance writes" on public.fin_tx for all using (public.fin_office() and public.can_branch(branch)) with check (public.fin_office() and public.can_branch(branch));
drop policy if exists "finance reads" on public.fin_payees;
create policy "finance reads" on public.fin_payees for select using (public.fin_viewer() and public.can_branch(branch));
drop policy if exists "finance writes" on public.fin_payees;
create policy "finance writes" on public.fin_payees for all using (public.fin_office() and public.can_branch(branch)) with check (public.fin_office() and public.can_branch(branch));
drop policy if exists "finance reads" on public.fin_recon;
create policy "finance reads" on public.fin_recon for select using (public.fin_viewer() and exists (select 1 from public.fin_accounts a where a.id = account_id and public.can_branch(a.branch)));
drop policy if exists "finance writes" on public.fin_recon;
create policy "finance writes" on public.fin_recon for all
  using (public.fin_office() and exists (select 1 from public.fin_accounts a where a.id = account_id and public.can_branch(a.branch)))
  with check (public.fin_office() and exists (select 1 from public.fin_accounts a where a.id = account_id and public.can_branch(a.branch)));
drop policy if exists "branch reports read" on public.fin_branch_reports;
create policy "branch reports read" on public.fin_branch_reports for select using (public.fin_viewer() and public.can_branch(branch));
drop policy if exists "branch reports write" on public.fin_branch_reports;
create policy "branch reports write" on public.fin_branch_reports for all using (public.fin_office() and public.can_branch(branch)) with check (public.fin_office() and public.can_branch(branch));
grant select, insert, update, delete on public.fin_branch_reports to authenticated;
grant all on public.fin_branch_reports to service_role;

-- Department heads need the list of units and funds to fill in a request.
drop policy if exists "finance reads" on public.fin_units;
create policy "finance reads" on public.fin_units for select using (public.fin_viewer() or public.has_access('requests'));
drop policy if exists "finance writes" on public.fin_units;
create policy "finance writes" on public.fin_units for all using (public.fin_office()) with check (public.fin_office());
drop policy if exists "requesters read funds" on public.fin_funds;
create policy "requesters read funds" on public.fin_funds for select using (public.has_access('requests'));

-- Requests: department heads see their own; finance and the pastor see all.
drop policy if exists "requests read" on public.fin_requests;
create policy "requests read" on public.fin_requests for select using (requested_by = auth.uid() or (public.fin_viewer() and public.can_branch(branch)));
drop policy if exists "requests create" on public.fin_requests;
create policy "requests create" on public.fin_requests for insert
  with check ((public.has_access('requests') or public.fin_office()) and requested_by = auth.uid() and status = 'pending' and public.can_branch(branch));
drop policy if exists "requests edit own pending" on public.fin_requests;
create policy "requests edit own pending" on public.fin_requests for update
  using (requested_by = auth.uid() and status = 'pending')
  with check (requested_by = auth.uid() and status in ('pending', 'cancelled'));
drop policy if exists "finance edits requests" on public.fin_requests;
create policy "finance edits requests" on public.fin_requests for update using (public.fin_office() and public.can_branch(branch)) with check (public.fin_office() and public.can_branch(branch));

drop policy if exists "retirements read" on public.fin_retirements;
create policy "retirements read" on public.fin_retirements for select
  using (public.fin_viewer() or exists (select 1 from public.fin_requests r where r.id = request_id and r.requested_by = auth.uid()));
drop policy if exists "retirements add" on public.fin_retirements;
create policy "retirements add" on public.fin_retirements for insert
  with check (public.fin_office() or exists (select 1 from public.fin_requests r where r.id = request_id and r.requested_by = auth.uid() and r.status = 'paid'));
drop policy if exists "retirements fix" on public.fin_retirements;
create policy "retirements fix" on public.fin_retirements for delete
  using (public.fin_office() or (created_by = auth.uid() and exists (select 1 from public.fin_requests r where r.id = request_id and r.status = 'paid')));

grant select, insert, update, delete on public.fin_accounts, public.fin_funds, public.fin_units, public.fin_tx, public.fin_requests,
  public.fin_retirements, public.fin_budgets, public.fin_pledges, public.fin_payees, public.fin_recon to authenticated;
grant all on public.fin_accounts, public.fin_funds, public.fin_units, public.fin_tx, public.fin_requests,
  public.fin_retirements, public.fin_budgets, public.fin_pledges, public.fin_payees, public.fin_recon to service_role;

-- Fill in who entered / asked, so it can't be faked.
create or replace function public.fin_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select coalesce(nullif(name, ''), email) into n from public.admin_staff where user_id = auth.uid();
  if tg_table_name = 'fin_requests' then new.requester := coalesce(n, new.requester, '');
  else new.entered_by := auth.uid(); new.entered_name := coalesce(n, ''); end if;
  return new;
end $$;
drop trigger if exists fin_stamp on public.fin_tx;
create trigger fin_stamp before insert on public.fin_tx for each row execute function public.fin_stamp();
drop trigger if exists fin_stamp on public.fin_requests;
create trigger fin_stamp before insert on public.fin_requests for each row execute function public.fin_stamp();

-- Every change to money records is kept (owners can read it in Treasury → Change log).
create or replace function public.fin_tx_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.fin_audit (by_user, by_email, action, entry_id, before, after)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), 'ledger ' || lower(tg_op), coalesce(new.id, old.id),
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
drop trigger if exists fin_tx_log on public.fin_tx;
create trigger fin_tx_log after insert or update or delete on public.fin_tx for each row execute function public.fin_tx_log();

-- ── The Pastor's decision ───────────────────────────────────────────────────
create or replace function public.fin_decide(p_id bigint, p_approve boolean, p_amount numeric default null, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if not public.fin_approver() then raise exception 'Only the Pastor (or full access) can approve requests.'; end if;
  if not exists (select 1 from public.fin_requests where id = p_id and public.can_branch(branch)) then raise exception 'This request is for another branch.'; end if;
  select coalesce(nullif(name, ''), email) into n from public.admin_staff where user_id = auth.uid();
  update public.fin_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         approved_amount = case when p_approve then coalesce(p_amount, amount) end,
         decided_by = coalesce(n, ''), decided_at = now(), decision_note = coalesce(p_note, '')
   where id = p_id and status = 'pending';
  if not found then raise exception 'This request has already been decided.'; end if;
end $$;
grant execute on function public.fin_decide(bigint, boolean, numeric, text) to authenticated;

-- ── Paying an approved request (records the money going out) ────────────────
create or replace function public.fin_pay(p_id bigint, p_account bigint, p_amount numeric, p_day date, p_reference text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare r public.fin_requests; n text; tx bigint;
begin
  if not public.fin_office() then raise exception 'Only the finance office can pay out.'; end if;
  select * into r from public.fin_requests where id = p_id for update;
  if r.status <> 'approved' then raise exception 'Only approved requests can be paid.'; end if;
  if not exists (select 1 from public.fin_accounts where id = p_account and public.can_branch(branch)) then raise exception 'You can’t pay from that account.'; end if;
  select coalesce(nullif(name, ''), email) into n from public.admin_staff where user_id = auth.uid();
  insert into public.fin_tx (day, kind, account_id, fund_id, unit_id, category, amount, who, description, reference, request_id)
  values (p_day, 'out', p_account, r.fund_id, r.unit_id, 'Department request', p_amount, r.requester, r.title, coalesce(p_reference, ''), r.id)
  returning id into tx;
  update public.fin_requests set status = 'paid', paid_amount = p_amount, paid_at = p_day, paid_by = coalesce(n, ''), pay_tx_id = tx where id = p_id;
  return tx;
end $$;
grant execute on function public.fin_pay(bigint, bigint, numeric, date, text) to authenticated;

-- Department head says "I've finished accounting for this money".
create or replace function public.fin_submit_retirement(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.fin_requests set status = 'retired'
   where id = p_id and status = 'paid' and (requested_by = auth.uid() or public.fin_office());
  if not found then raise exception 'Could not submit.'; end if;
end $$;
grant execute on function public.fin_submit_retirement(bigint) to authenticated;

-- ── Receipts (private) ──────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fin-receipts', 'fin-receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;
drop policy if exists "fin receipts: upload" on storage.objects;
create policy "fin receipts: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'fin-receipts' and (split_part(name, '/', 1) = auth.uid()::text or public.fin_office()));
drop policy if exists "fin receipts: read" on storage.objects;
create policy "fin receipts: read" on storage.objects for select to authenticated
  using (bucket_id = 'fin-receipts' and (split_part(name, '/', 1) = auth.uid()::text or public.fin_viewer()));

-- ── Starting set-up (rename or add more in Finance → Settings) ──────────────
insert into public.fin_accounts (name, kind, bank, number, receives, sort)
select * from (values
  ('Cash in hand', 'cash', '', '', 'cash', 1),
  ('Providus Bank — Offering account', 'bank', 'Providus Bank', '1307917459', 'transfer', 2),
  ('Globus Bank — Camp Nehemiah', 'bank', 'Globus Bank', '1000472206', '', 3)
) v(name, kind, bank, number, receives, sort)
where not exists (select 1 from public.fin_accounts);

insert into public.fin_funds (name, kind, description, sort) values
  ('General Fund', 'general', 'Day-to-day running of the church.', 1),
  ('Building Project', 'project', 'Church building and facilities.', 2),
  ('Camp Nehemiah', 'project', 'The annual Camp Nehemiah.', 3),
  ('Welfare', 'welfare', 'Helping members and people in need.', 4),
  ('Missions & Outreach', 'project', 'Evangelism, outreaches and missions.', 5)
on conflict (name) do nothing;

-- The church's units (the request form also has "Other" with a box to type in).
-- Technical and Logistics were merged into one unit (22 Dec 2026); the old Technical row keeps its history.
update public.fin_units set name = 'Technical and Logistics'
 where name = 'Technical' and not exists (select 1 from public.fin_units where name = 'Technical and Logistics');
-- Renamed unit: keeps its history (requests, budgets) under the new name.
update public.fin_units set name = 'Creative Arts and Content Creation'
 where name = 'Creative Arts and Drama' and not exists (select 1 from public.fin_units where name = 'Creative Arts and Content Creation');
update public.fin_units set active = false
 where name not in ('Sanitation', 'Decoration', 'Technical and Logistics', 'Media and Publicity', 'Creative Arts and Content Creation', 'Choir', 'Prayer',
   'Evangelism and Bible Study', 'Follow-up and Discipleship', 'Secretariat / Admin', 'Diaspora', 'Welfare and Pastoral', 'Children',
   'Elderly Care', 'Protocol', 'Oke-Aro Branch');
insert into public.fin_units (name) values
  ('Sanitation'), ('Decoration'), ('Technical and Logistics'), ('Media and Publicity'), ('Creative Arts and Content Creation'), ('Choir'), ('Prayer'),
  ('Evangelism and Bible Study'), ('Follow-up and Discipleship'), ('Secretariat / Admin'), ('Diaspora'), ('Welfare and Pastoral'), ('Children'),
  ('Elderly Care'), ('Protocol'), ('Oke-Aro Branch')
on conflict (name) do update set active = true;

insert into public.fin_accounts (name, kind, receives, branch, sort)
select 'Oke-Aro — Cash in hand', 'cash', 'cash', 'oke-aro', 10
where not exists (select 1 from public.fin_accounts where branch = 'oke-aro');

-- ════════════════════════════════════════════════════════════════════════════
-- Bank statements, alerts, cash counts and closing a month
-- ════════════════════════════════════════════════════════════════════════════
create table if not exists public.fin_bank_imports (
  id           bigint generated always as identity primary key,
  account_id   bigint not null references public.fin_accounts (id) on delete cascade,
  period_from  date,
  period_to    date,
  opening      numeric(14, 2),
  closing      numeric(14, 2),
  file_path    text,
  line_count   int not null default 0,
  imported_by  text not null default '',
  imported_at  timestamptz not null default now()
);
-- Every line from a bank statement or bank alert
create table if not exists public.fin_bank_lines (
  id          bigint generated always as identity primary key,
  account_id  bigint not null references public.fin_accounts (id) on delete cascade,
  import_id   bigint references public.fin_bank_imports (id) on delete set null,
  day         date not null,
  narration   text not null default '',
  credit      numeric(14, 2) not null default 0,
  debit       numeric(14, 2) not null default 0,
  balance     numeric(14, 2),
  ref         text not null default '',
  source      text not null default 'statement' check (source in ('statement', 'alert')),
  ext_id      text unique,                              -- e-mail id for alerts (no duplicates)
  status      text not null default 'open' check (status in ('open', 'matched', 'ignored')),
  match_kind  text check (match_kind in ('ledger', 'service')),
  match_id    bigint,
  note        text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists fin_bank_lines_acct_day on public.fin_bank_lines (account_id, day);

-- Cash counted by hand (church cash box)
create table if not exists public.fin_cash_counts (
  id         bigint generated always as identity primary key,
  account_id bigint not null references public.fin_accounts (id) on delete cascade,
  day        date not null,
  counted    numeric(14, 2) not null,
  expected   numeric(14, 2),
  note       text not null default '',
  counted_by text not null default '',
  created_at timestamptz not null default now()
);

-- Closed months: nothing in that branch and month can be changed afterwards (full access can re-open).
create table if not exists public.fin_month_locks (
  branch    text not null check (branch in ('laibuga', 'oke-aro')),
  month     text not null,
  locked_by text not null default '',
  locked_at timestamptz not null default now(),
  primary key (branch, month)
);

alter table public.fin_bank_imports enable row level security;
alter table public.fin_bank_lines   enable row level security;
alter table public.fin_cash_counts  enable row level security;
alter table public.fin_month_locks  enable row level security;

do $$ declare t text; begin
  foreach t in array array['fin_bank_imports', 'fin_bank_lines', 'fin_cash_counts'] loop
    execute format('drop policy if exists "finance reads" on public.%I', t);
    execute format('create policy "finance reads" on public.%I for select using (public.fin_viewer() and exists (select 1 from public.fin_accounts a where a.id = account_id and public.can_branch(a.branch)))', t);
    execute format('drop policy if exists "finance writes" on public.%I', t);
    execute format('create policy "finance writes" on public.%I for all using (public.fin_office() and exists (select 1 from public.fin_accounts a where a.id = account_id and public.can_branch(a.branch))) with check (public.fin_office() and exists (select 1 from public.fin_accounts a where a.id = account_id and public.can_branch(a.branch)))', t);
  end loop;
end $$;
drop policy if exists "locks read" on public.fin_month_locks;
create policy "locks read" on public.fin_month_locks for select using (public.fin_viewer() or public.has_access('treasury'));
drop policy if exists "locks close" on public.fin_month_locks;
create policy "locks close" on public.fin_month_locks for insert with check (public.fin_office() and public.can_branch(branch));
drop policy if exists "locks reopen" on public.fin_month_locks;
create policy "locks reopen" on public.fin_month_locks for delete using (public.is_chat_admin());
grant select, insert, update, delete on public.fin_bank_imports, public.fin_bank_lines, public.fin_cash_counts, public.fin_month_locks to authenticated;
grant all on public.fin_bank_imports, public.fin_bank_lines, public.fin_cash_counts, public.fin_month_locks to service_role;

-- Block changes inside a closed month (runs after the branch is filled in).
create or replace function public.fin_lock_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if public.is_chat_admin() then return coalesce(new, old); end if;
  for r in select x.branch, x.day from (select (case when tg_op = 'DELETE' then old else new end).*) x loop
    if exists (select 1 from public.fin_month_locks l where l.branch = r.branch and l.month = to_char(r.day, 'YYYY-MM')) then
      raise exception 'That month has been closed. Ask someone with full access to re-open it.';
    end if;
  end loop;
  if tg_op = 'UPDATE' and exists (select 1 from public.fin_month_locks l where l.branch = old.branch and l.month = to_char(old.day, 'YYYY-MM')) then
    raise exception 'That month has been closed. Ask someone with full access to re-open it.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists zz_fin_lock on public.fin_tx;
create trigger zz_fin_lock before insert or update or delete on public.fin_tx for each row execute function public.fin_lock_check();
drop trigger if exists zz_fin_lock on public.fin_entries;
create trigger zz_fin_lock before insert or update or delete on public.fin_entries for each row execute function public.fin_lock_check();

-- The Treasury unit keeps the church cash: let them record cash they spend (from cash accounts only).
drop policy if exists "treasury records cash spent" on public.fin_tx;
create policy "treasury records cash spent" on public.fin_tx for insert
  with check (public.has_access('treasury') and kind = 'out'
              and exists (select 1 from public.fin_accounts a where a.id = account_id and a.kind = 'cash' and public.can_branch(a.branch)));
drop policy if exists "treasury sees cash spent" on public.fin_tx;
create policy "treasury sees cash spent" on public.fin_tx for select
  using (public.has_access('treasury') and exists (select 1 from public.fin_accounts a where a.id = account_id and a.kind = 'cash' and public.can_branch(a.branch)));
drop policy if exists "treasury fixes own cash spent" on public.fin_tx;
create policy "treasury fixes own cash spent" on public.fin_tx for delete
  using (public.has_access('treasury') and entered_by = auth.uid() and created_at > now() - interval '7 days');
drop policy if exists "treasury sees cash accounts" on public.fin_accounts;
create policy "treasury sees cash accounts" on public.fin_accounts for select using (public.has_access('treasury') and kind = 'cash' and public.can_branch(branch));
drop policy if exists "treasury reads units" on public.fin_units;
create policy "treasury reads units" on public.fin_units for select using (public.has_access('treasury'));
