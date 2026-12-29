-- Live chat: people can edit their own message for 15 minutes after sending it (2026-12-29).
-- Run after supabase-chat.sql and supabase-admin-roles.sql, BEFORE the site code that uses it goes live.
-- Additive; safe to run again.
--
-- "Their own" is proved with a secret key kept in the sender's browser. The message stores only a hash of
-- it. (The device id can't be used for this: everyone who reads the chat can see it.)
alter table public.chat_messages add column if not exists edit_hash text check (char_length(edit_hash) = 64);
alter table public.chat_messages add column if not exists edited_at timestamptz;

-- The 15 minutes count from the database's clock, whatever time the browser sends.
create or replace function public.chat_edit_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  new.edited_at := null;
  if new.edit_hash is not null then new.created_at := now(); end if;
  return new;
end $$;
drop trigger if exists chat_edit_guard on public.chat_messages;
create trigger chat_edit_guard before insert on public.chat_messages
  for each row execute function public.chat_edit_guard();

-- The only way for people to edit: right key, not hidden by the media team, sent under 15 minutes ago.
create or replace function public.chat_edit(p_message bigint, p_body text, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.chat_messages;
  txt text := trim(coalesce(p_body, ''));
begin
  if char_length(txt) not between 1 and 500 then return jsonb_build_object('ok', false, 'error', 'length'); end if;
  select * into m from public.chat_messages where id = p_message for update;
  if m.id is null or m.hidden or m.edit_hash is null or p_key is null
     or m.edit_hash <> encode(sha256(convert_to(p_key, 'UTF8')), 'hex') then
    return jsonb_build_object('ok', false, 'error', 'not allowed');
  end if;
  if m.created_at <= now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'error', 'too late'); end if;
  if m.edited_at > now() - interval '3 seconds' then return jsonb_build_object('ok', false, 'error', 'slow down'); end if;
  if txt = m.body then return jsonb_build_object('ok', true, 'edited_at', m.edited_at); end if;
  update public.chat_messages set body = txt, edited_at = now() where id = p_message returning * into m;
  return jsonb_build_object('ok', true, 'edited_at', m.edited_at);
end $$;
revoke all on function public.chat_edit(bigint, text, text) from public;
grant execute on function public.chat_edit(bigint, text, text) to anon, authenticated;
