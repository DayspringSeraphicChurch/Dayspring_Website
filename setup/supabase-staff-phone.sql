-- Team & access: a phone / WhatsApp number for each team member. Safe to run again.
alter table public.admin_staff add column if not exists phone text not null default '' check (char_length(phone) <= 30);
