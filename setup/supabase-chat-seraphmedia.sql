-- One live chat with Seraphmedia (2026-12-31). Run after supabase-chat-edit.sql, BEFORE the site code
-- that uses it goes live. Additive; safe to run again.
--
-- sm_id is the message's id on Seraphmedia: set on messages that came from there, and on ours once sent.
alter table public.chat_messages add column if not exists sm_id text check (char_length(sm_id) <= 80);
create unique index if not exists chat_messages_sm_id on public.chat_messages (sm_id);

-- Only the website's server may set sm_id. Otherwise unchanged from supabase-chat-edit.sql.
create or replace function public.chat_edit_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  new.edited_at := null;
  if coalesce(auth.role(), '') <> 'service_role' then new.sm_id := null; end if;
  if new.edit_hash is not null then new.created_at := now(); end if;
  return new;
end $$;
