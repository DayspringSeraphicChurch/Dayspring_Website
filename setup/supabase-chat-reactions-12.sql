-- Live chat reactions: twelve emojis, hands in medium-dark skin tone (🏾). Run after
-- supabase-chat-reactions.sql. Safe to run again.
alter table public.chat_reactions drop constraint if exists chat_reactions_emoji_check;
update public.chat_reactions set emoji = emoji || '🏾' where emoji in ('🙏', '🙌', '👏');
alter table public.chat_reactions add constraint chat_reactions_emoji_check
  check (emoji in ('🙏🏾', '❤️', '🙌🏾', '🔥', '👏🏾', '😂', '👍🏾', '😭', '🎉', '💯', '🕊️', '✨'));
