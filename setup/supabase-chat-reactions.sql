-- Live chat reactions: anyone can react to a message with one of a few emojis (tap again to undo).
-- Reactions by the media team (chat admins) are marked, so people know their message was seen.
-- Run after supabase-chat.sql and supabase-chat-fresh.sql. Additive; safe to run again.

create table if not exists public.chat_reactions (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  message_id  bigint not null references public.chat_messages (id) on delete cascade,
  emoji       text not null check (emoji in ('🙏', '❤️', '🙌', '🔥', '👏', '😂')),
  name        text not null check (char_length(name) between 1 and 40),
  device      text not null check (char_length(device) between 8 and 64),
  from_admin  boolean not null default false,
  unique (message_id, device, emoji)
);
create index if not exists chat_reactions_msg on public.chat_reactions (message_id);
alter table public.chat_reactions enable row level security;

-- Read: the same people who can see the message (its own rules apply inside the check).
drop policy if exists "read reactions" on public.chat_reactions;
create policy "read reactions" on public.chat_reactions for select
  using (exists (select 1 from public.chat_messages m where m.id = message_id));
grant select on public.chat_reactions to anon, authenticated;
revoke insert, update, delete on public.chat_reactions from anon, authenticated;

-- Add or remove a reaction (a second tap undoes it). The only way to write, so the rules hold:
-- the message must be visible in the current chat, and "from the media team" is decided here.
create or replace function public.chat_react(p_message bigint, p_emoji text, p_name text, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  admin boolean := public.is_chat_admin();
  ok boolean;
  removed int;
begin
  select (not m.hidden and m.created_at >= public.chat_cutoff()) or admin into ok
    from public.chat_messages m where m.id = p_message;
  if not coalesce(ok, false) then return jsonb_build_object('ok', false); end if;
  if (select count(*) from public.chat_reactions where device = p_device and created_at > now() - interval '1 minute') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'slow down');
  end if;
  delete from public.chat_reactions where message_id = p_message and device = p_device and emoji = p_emoji;
  get diagnostics removed = row_count;
  if removed = 0 then
    insert into public.chat_reactions (message_id, emoji, name, device, from_admin)
    values (p_message, p_emoji, left(coalesce(nullif(trim(p_name), ''), 'Guest'), 40), p_device, admin);
  end if;
  return jsonb_build_object('ok', true, 'on', removed = 0);
end $$;
revoke all on function public.chat_react(bigint, text, text, text) from public;
grant execute on function public.chat_react(bigint, text, text, text) to anon, authenticated;
