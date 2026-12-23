-- Seraphmedia webhooks: every message received by /api/seraphmedia is kept here (already applied live).
create table if not exists public.seraph_webhooks (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  event text,
  title text,
  headers jsonb not null default '{}',
  body text not null default ''
);
alter table public.seraph_webhooks enable row level security;
drop policy if exists "team reads webhooks" on public.seraph_webhooks;
create policy "team reads webhooks" on public.seraph_webhooks for select using (public.has_access('live'));
