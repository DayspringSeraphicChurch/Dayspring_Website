-- Security hardening (2026-12-13). Safe to run again. Changes no data.
-- 1) Trigger and internal helper functions can't be called from the website's API at all.
do $$ declare f text; begin
  foreach f in array array['announcements_stamp()','chat_rate_limit()','cms_stamp()','fin_lock_check()','fin_log()','fin_stamp()',
    'fin_tx_branch()','fin_tx_log()','keep_an_owner()','lms_comment_stamp()','lms_exam_answer_after()','rls_auto_enable()',
    'stamp_who()','vision_stamp()'] loop
    begin execute format('revoke execute on function public.%s from public, anon, authenticated', f); exception when undefined_function then null; end;
  end loop;
end $$;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('lms_exam_close','lms_exam_sweep','lms_exam_total','lms_exam_touch') loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- 2) Actions that need a signed-in person: visitors who aren't signed in can't even call them.
--    (Each one already checks who is asking; this is a second lock.)
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('exam_event','exam_list','exam_remark','exam_reset','exam_result','exam_save',
             'exam_start','exam_submit','fin_decide','fin_pay','fin_submit_retirement','fin_approver','lms_complete','lms_finish',
             'lms_quiz_questions','lms_submit_quiz','lms_unlocked') loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- 3) Fixed search path on the two functions that didn't have one.
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('lms_section','lms_exam_touch') loop
    execute format('alter function %s set search_path = public', r.sig);
  end loop;
end $$;

-- 4) Second lock behind the row rules: visitors who aren't signed in get no access at all to staff-only and student-only tables.
do $$ declare r record; begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r'
             and (c.relname like 'fin\_%' or c.relname like 'lms\_%' or c.relname like 'followup\_%'
                  or c.relname in ('attendance','admin_staff','chat_admins','notify_log','push_subscriptions','live_prayers')) loop
    execute format('revoke all on table public.%I from anon', r.relname);
  end loop;
end $$;
