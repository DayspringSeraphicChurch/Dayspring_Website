-- Security fixes from the 22 Dec 2026 sweep (already applied to the live database). Safe to run again.
-- Supabase advisor: fixed search_path on lagos_today().
alter function public.lagos_today() set search_path = public;
-- chat_cutoff_after() is an internal helper; only chat_cutoff()/chat_view_cutoff() need to call it.
revoke execute on function public.chat_cutoff_after(text) from public, anon, authenticated;
