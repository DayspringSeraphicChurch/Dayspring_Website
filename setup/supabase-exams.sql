-- Dayspring exams: Foundational Class, Discipleship Class and School of Ministry.
-- Run AFTER supabase-elearning-classes.sql (it needs lms_teaches / lms_enrolled). Safe to run again.
--
-- How it stays fair:
--  • Students never read the questions table. They get their paper from exam_start(), which leaves
--    out the answer key and puts questions and options in a different order for each student.
--  • The clock lives on the server: the deadline is set when they start, refreshing doesn't reset it,
--    and nothing can be saved after it.
--  • One attempt per student. Each time they leave the page it is logged; on the last allowed exit the
--    exam submits itself.
--  • Supervised exams need the code the invigilator announces in the hall.

-- ── Tables ────────────────────────────────────────────────────────────────────
create table if not exists public.lms_exams (
  id            bigint generated always as identity primary key,
  course        text not null check (course in ('foundational-class', 'discipleship-class', 'school-of-ministry')),
  title         text not null check (char_length(title) between 2 and 160),
  instructions  text not null default '' check (char_length(instructions) <= 4000),
  mode          text not null default 'home' check (mode in ('home', 'supervised')),
  access_code   text not null default '' check (char_length(access_code) <= 20),
  opens_at      timestamptz,
  closes_at     timestamptz,
  duration_min  int not null default 60 check (duration_min between 5 and 600),
  max_exits     int not null default 3 check (max_exits between 1 and 10),
  shuffle       boolean not null default true,
  pass_mark     int not null default 50 check (pass_mark between 0 and 100),
  status        text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  results_released boolean not null default false,
  source        text not null default '',
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.lms_exam_questions (
  id         bigint generated always as identity primary key,
  exam_id    bigint not null references public.lms_exams (id) on delete cascade,
  position   int not null default 1,
  section    text not null default '' check (char_length(section) <= 160),
  type       text not null check (type in ('mcq', 'tf', 'short', 'essay')),
  prompt     text not null check (char_length(prompt) between 1 and 4000),
  options    jsonb not null default '[]'::jsonb,         -- ["option A", "option B", …] (mcq); tf uses ["True","False"]
  correct    int,                                        -- index into options (mcq / tf)
  answer     text not null default '',                   -- model answer (short / essay)
  guide      text not null default '',                   -- marking guide: points the examiner looks for
  marks      numeric(6,2) not null default 1 check (marks >= 0)
);
create index if not exists lms_exam_questions_exam on public.lms_exam_questions (exam_id, position);

create table if not exists public.lms_exam_attempts (
  id            bigint generated always as identity primary key,
  exam_id       bigint not null references public.lms_exams (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  started_at    timestamptz not null default now(),
  deadline      timestamptz not null,
  submitted_at  timestamptz,
  status        text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'auto_submitted', 'timed_out')),
  exits         int not null default 0,
  events        jsonb not null default '[]'::jsonb,      -- [{at, kind, detail}]
  device        text not null default '',
  auto_score    numeric(8,2) not null default 0,         -- objective questions
  score         numeric(8,2),                            -- everything, once marked
  total         numeric(8,2) not null default 0,
  fully_marked  boolean not null default false,
  feedback      text not null default '',
  unique (exam_id, user_id)
);

create table if not exists public.lms_exam_answers (
  attempt_id  bigint not null references public.lms_exam_attempts (id) on delete cascade,
  question_id bigint not null references public.lms_exam_questions (id) on delete cascade,
  choice      int,
  text        text not null default '' check (char_length(text) <= 20000),
  saved_at    timestamptz not null default now(),
  mark        numeric(6,2),
  comment     text not null default '',
  ai_mark     numeric(6,2),
  ai_comment  text not null default '',
  primary key (attempt_id, question_id)
);

alter table public.lms_exams          enable row level security;
alter table public.lms_exam_questions enable row level security;
alter table public.lms_exam_attempts  enable row level security;
alter table public.lms_exam_answers   enable row level security;

-- ── Who may see what: only the examiners of that class. Students go through the functions below.
create or replace function public.lms_exam_teaches(p_exam bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.lms_teaches(course) from lms_exams where id = p_exam), false);
$$;
create or replace function public.lms_attempt_teaches(p_attempt bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.lms_exam_teaches(exam_id) from lms_exam_attempts where id = p_attempt), false);
$$;

drop policy if exists "examiners: exams" on public.lms_exams;
create policy "examiners: exams" on public.lms_exams for all using (public.lms_teaches(course)) with check (public.lms_teaches(course));
drop policy if exists "examiners: questions" on public.lms_exam_questions;
create policy "examiners: questions" on public.lms_exam_questions for all using (public.lms_exam_teaches(exam_id)) with check (public.lms_exam_teaches(exam_id));
drop policy if exists "examiners: attempts" on public.lms_exam_attempts;
create policy "examiners: attempts" on public.lms_exam_attempts for all using (public.lms_exam_teaches(exam_id)) with check (public.lms_exam_teaches(exam_id));
drop policy if exists "examiners: answers" on public.lms_exam_answers;
create policy "examiners: answers" on public.lms_exam_answers for all using (public.lms_attempt_teaches(attempt_id)) with check (public.lms_attempt_teaches(attempt_id));

grant select, insert, update, delete on public.lms_exams, public.lms_exam_questions, public.lms_exam_attempts, public.lms_exam_answers to authenticated;
grant all on public.lms_exams, public.lms_exam_questions, public.lms_exam_attempts, public.lms_exam_answers to service_role;

-- Who changed the exam last.
create or replace function public.lms_exam_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and coalesce(new.created_by, '') = '' then
    new.created_by := coalesce((select coalesce(nullif(name, ''), email) from admin_staff where user_id = auth.uid()), '');
  end if;
  return new;
end $$;
drop trigger if exists lms_exam_touch on public.lms_exams;
create trigger lms_exam_touch before insert or update on public.lms_exams for each row execute function public.lms_exam_touch();

-- ── Marking ───────────────────────────────────────────────────────────────────
-- Adds up an attempt: objective questions are marked automatically; written ones count once the
-- examiner has given a mark.
create or replace function public.lms_exam_total(p_attempt bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a lms_exam_attempts; v_auto numeric := 0; v_all numeric := 0; v_total numeric := 0; v_open int := 0;
begin
  select * into a from lms_exam_attempts where id = p_attempt;
  if a.id is null then return; end if;
  -- objective marks (always recomputed, so a corrected answer key re-marks everyone)
  update lms_exam_answers x set mark = case when x.choice is not null and x.choice = q.correct then q.marks else 0 end
    from lms_exam_questions q where q.id = x.question_id and x.attempt_id = p_attempt and q.type in ('mcq', 'tf');
  select coalesce(sum(marks), 0) into v_total from lms_exam_questions where exam_id = a.exam_id;
  select coalesce(sum(case when q.type in ('mcq', 'tf') then coalesce(x.mark, 0) else 0 end), 0),
         coalesce(sum(coalesce(x.mark, 0)), 0)
    into v_auto, v_all
    from lms_exam_answers x join lms_exam_questions q on q.id = x.question_id where x.attempt_id = p_attempt;
  -- written questions still waiting for a mark (a blank answer counts as marked: 0)
  select count(*) into v_open from lms_exam_questions q
    join lms_exam_answers x on x.question_id = q.id and x.attempt_id = p_attempt
   where q.exam_id = a.exam_id and q.type in ('short', 'essay') and x.mark is null and btrim(x.text) <> '';
  update lms_exam_attempts set auto_score = v_auto, score = v_all, total = v_total, fully_marked = (v_open = 0 and status <> 'in_progress')
   where id = p_attempt;
end $$;

-- Close an attempt (on submit, on the last exit, or when the time runs out).
create or replace function public.lms_exam_close(p_attempt bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- every question gets a row, so unanswered ones show as blank and score 0
  insert into lms_exam_answers (attempt_id, question_id)
  select p_attempt, q.id from lms_exam_questions q join lms_exam_attempts a on a.exam_id = q.exam_id
   where a.id = p_attempt on conflict do nothing;
  update lms_exam_answers x set mark = 0 from lms_exam_questions q
   where q.id = x.question_id and x.attempt_id = p_attempt and q.type in ('short', 'essay') and btrim(x.text) = '' and x.mark is null;
  update lms_exam_attempts set status = p_status, submitted_at = least(now(), deadline + interval '1 minute')
   where id = p_attempt and status = 'in_progress';
  perform lms_exam_total(p_attempt);
end $$;

-- Re-add after the examiner marks a written answer.
create or replace function public.lms_exam_answer_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if (select status from lms_exam_attempts where id = new.attempt_id) <> 'in_progress' then
    perform lms_exam_total(new.attempt_id);
  end if;
  return null;
end $$;
drop trigger if exists lms_exam_answer_after on public.lms_exam_answers;
create trigger lms_exam_answer_after after update of mark on public.lms_exam_answers for each row execute function public.lms_exam_answer_after();

-- Any attempts whose time is up are closed (called whenever anyone opens the exam).
create or replace function public.lms_exam_sweep(p_exam bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from lms_exam_attempts where exam_id = p_exam and status = 'in_progress' and now() > deadline + interval '30 seconds' loop
    perform lms_exam_close(r.id, 'timed_out');
  end loop;
end $$;

-- ── Student functions ────────────────────────────────────────────────────────
-- Exams for the classes I'm in, with where I stand on each.
create or replace function public.exam_list() returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  perform lms_exam_sweep(e.id) from lms_exams e join lms_exam_attempts a on a.exam_id = e.id
   where a.user_id = auth.uid() and a.status = 'in_progress';
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'course', e.course, 'title', e.title, 'mode', e.mode, 'opens_at', e.opens_at, 'closes_at', e.closes_at,
      'duration_min', e.duration_min, 'questions', (select count(*) from lms_exam_questions where exam_id = e.id),
      'total', (select coalesce(sum(marks), 0) from lms_exam_questions where exam_id = e.id),
      'closed', e.status = 'closed' or (e.closes_at is not null and now() > e.closes_at),
      'attempt', case when a.id is null then null else jsonb_build_object(
          'status', a.status, 'started_at', a.started_at, 'submitted_at', a.submitted_at, 'deadline', a.deadline,
          'released', e.results_released,
          'score', case when e.results_released then a.score end,
          'total', case when e.results_released then a.total end,
          'pass_mark', e.pass_mark,
          'feedback', case when e.results_released then a.feedback end) end
    ) order by coalesce(e.opens_at, e.created_at) desc), '[]'::jsonb) into out
  from lms_exams e
  left join lms_exam_attempts a on a.exam_id = e.id and a.user_id = auth.uid()
  where e.status in ('published', 'closed') and lms_enrolled(e.course);
  return out;
end $$;

-- My paper, without the answer key. Questions (and options) come in an order of their own for each
-- student, the same every time they reload. Starts the clock the first time.
create or replace function public.exam_start(p_exam bigint, p_code text default '', p_device text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare e lms_exams; a lms_exam_attempts; v_name text; v_adm text; v_paper jsonb; v_answers jsonb;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into e from lms_exams where id = p_exam;
  if e.id is null or e.status = 'draft' or not lms_enrolled(e.course) then raise exception 'This exam is not open to you.'; end if;
  perform lms_exam_sweep(p_exam);
  select * into a from lms_exam_attempts where exam_id = p_exam and user_id = auth.uid();
  if a.id is null then
    if e.status = 'closed' or (e.closes_at is not null and now() > e.closes_at) then raise exception 'This exam has closed.'; end if;
    if e.opens_at is not null and now() < e.opens_at then raise exception 'This exam opens on %.', to_char(e.opens_at at time zone 'Africa/Lagos', 'FMDay DD Mon, HH12:MI AM'); end if;
    if e.mode = 'supervised' and lower(btrim(coalesce(p_code, ''))) <> lower(btrim(e.access_code)) then raise exception 'CODE'; end if;
    if not exists (select 1 from lms_exam_questions where exam_id = p_exam) then raise exception 'This exam has no questions yet.'; end if;
    insert into lms_exam_attempts (exam_id, user_id, deadline, device, events)
    values (p_exam, auth.uid(),
            case when e.closes_at is null then now() + make_interval(mins => e.duration_min) else least(now() + make_interval(mins => e.duration_min), e.closes_at) end,
            left(coalesce(p_device, ''), 200), jsonb_build_array(jsonb_build_object('at', now(), 'kind', 'start', 'detail', left(coalesce(p_device, ''), 200))))
    returning * into a;
  elsif a.status <> 'in_progress' then
    raise exception 'DONE';
  else
    update lms_exam_attempts set events = events || jsonb_build_array(jsonb_build_object('at', now(), 'kind', 'resume', 'detail', left(coalesce(p_device, ''), 200)))
     where id = a.id;
  end if;

  select coalesce(nullif(x.full_name, ''), s.full_name, ''), coalesce(x.admission_no, '') into v_name, v_adm
    from lms_students s left join lms_applications x on x.user_id = s.user_id and x.course = e.course and x.status = 'approved'
   where s.user_id = auth.uid() limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'section', q.section, 'type', q.type, 'prompt', q.prompt, 'marks', q.marks,
      'options', (select coalesce(jsonb_agg(jsonb_build_object('i', o.i - 1, 't', o.t) order by
                    case when e.shuffle and q.type = 'mcq' then md5(a.id::text || ':' || q.id::text || ':' || o.i::text) else lpad(o.i::text, 6, '0') end), '[]'::jsonb)
                  from jsonb_array_elements_text(q.options) with ordinality o(t, i))
    ) order by
      (select min(q2.position) from lms_exam_questions q2 where q2.exam_id = q.exam_id and q2.section = q.section), -- sections stay together, in order
      case when e.shuffle then '' else lpad(q.position::text, 6, '0') end,
      case when e.shuffle then md5(a.id::text || ':' || q.id::text) else lpad(q.id::text, 12, '0') end), '[]'::jsonb)
    into v_paper
    from lms_exam_questions q where q.exam_id = p_exam;

  select coalesce(jsonb_object_agg(question_id::text, jsonb_build_object('c', choice, 't', text)), '{}'::jsonb) into v_answers
    from lms_exam_answers where attempt_id = a.id;

  return jsonb_build_object('attempt', a.id, 'title', e.title, 'course', e.course, 'instructions', e.instructions, 'mode', e.mode,
    'deadline', a.deadline, 'now', now(), 'exits', a.exits, 'max_exits', e.max_exits,
    'name', coalesce(v_name, ''), 'admission', coalesce(v_adm, ''), 'questions', v_paper, 'answers', v_answers);
end $$;

-- Save one answer (autosaved as they go). Refused once the time is up.
create or replace function public.exam_save(p_attempt bigint, p_question bigint, p_choice int default null, p_text text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare a lms_exam_attempts;
begin
  select * into a from lms_exam_attempts where id = p_attempt and user_id = auth.uid();
  if a.id is null then raise exception 'Not your exam.'; end if;
  if a.status <> 'in_progress' then return jsonb_build_object('closed', true); end if;
  if now() > a.deadline + interval '30 seconds' then perform lms_exam_close(a.id, 'timed_out'); return jsonb_build_object('closed', true); end if;
  if not exists (select 1 from lms_exam_questions where id = p_question and exam_id = a.exam_id) then raise exception 'Unknown question.'; end if;
  insert into lms_exam_answers (attempt_id, question_id, choice, text, saved_at)
  values (a.id, p_question, p_choice, left(coalesce(p_text, ''), 20000), now())
  on conflict (attempt_id, question_id) do update set choice = excluded.choice, text = excluded.text, saved_at = now();
  return jsonb_build_object('ok', true, 'deadline', a.deadline, 'now', now());
end $$;

-- Something happened on the student's screen (left the page, left full screen, tried to copy…).
-- Leaving counts towards the limit; on the last allowed exit the exam submits itself.
create or replace function public.exam_event(p_attempt bigint, p_kind text, p_detail text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare a lms_exam_attempts; v_max int; v_counts boolean := p_kind in ('left', 'fullscreen_exit');
begin
  select * into a from lms_exam_attempts where id = p_attempt and user_id = auth.uid();
  if a.id is null then raise exception 'Not your exam.'; end if;
  if a.status <> 'in_progress' then return jsonb_build_object('closed', true, 'status', a.status); end if;
  select max_exits into v_max from lms_exams where id = a.exam_id;
  update lms_exam_attempts
     set exits = exits + case when v_counts then 1 else 0 end,
         events = case when jsonb_array_length(events) < 500 then events || jsonb_build_array(jsonb_build_object('at', now(), 'kind', left(p_kind, 30), 'detail', left(coalesce(p_detail, ''), 200))) else events end
   where id = a.id returning * into a;
  if a.exits >= v_max then
    perform lms_exam_close(a.id, 'auto_submitted');
    return jsonb_build_object('closed', true, 'status', 'auto_submitted', 'exits', a.exits, 'max', v_max);
  end if;
  if now() > a.deadline + interval '30 seconds' then
    perform lms_exam_close(a.id, 'timed_out');
    return jsonb_build_object('closed', true, 'status', 'timed_out');
  end if;
  return jsonb_build_object('exits', a.exits, 'max', v_max);
end $$;

-- Hand in.
create or replace function public.exam_submit(p_attempt bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a lms_exam_attempts;
begin
  select * into a from lms_exam_attempts where id = p_attempt and user_id = auth.uid();
  if a.id is null then raise exception 'Not your exam.'; end if;
  if a.status = 'in_progress' then
    perform lms_exam_close(a.id, case when now() > a.deadline + interval '30 seconds' then 'timed_out' else 'submitted' end);
  end if;
  select * into a from lms_exam_attempts where id = p_attempt;
  return jsonb_build_object('status', a.status, 'submitted_at', a.submitted_at);
end $$;

-- My marked script, once the examiner has released results.
create or replace function public.exam_result(p_exam bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e lms_exams; a lms_exam_attempts; v jsonb;
begin
  select * into e from lms_exams where id = p_exam;
  select * into a from lms_exam_attempts where exam_id = p_exam and user_id = auth.uid();
  if e.id is null or a.id is null then raise exception 'No result.'; end if;
  if not e.results_released then return jsonb_build_object('released', false, 'status', a.status); end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'section', q.section, 'type', q.type, 'prompt', q.prompt, 'marks', q.marks, 'options', q.options, 'correct', q.correct,
      'choice', x.choice, 'text', coalesce(x.text, ''), 'mark', x.mark, 'comment', coalesce(x.comment, '')
    ) order by q.position, q.id), '[]'::jsonb) into v
    from lms_exam_questions q left join lms_exam_answers x on x.question_id = q.id and x.attempt_id = a.id
   where q.exam_id = p_exam;
  return jsonb_build_object('released', true, 'title', e.title, 'course', e.course, 'score', a.score, 'total', a.total,
    'pass_mark', e.pass_mark, 'feedback', a.feedback, 'status', a.status, 'submitted_at', a.submitted_at, 'questions', v);
end $$;

-- Examiner: re-add every script (after changing the answer key), and close any that ran out of time.
create or replace function public.exam_remark(p_exam bigint) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if not lms_exam_teaches(p_exam) then raise exception 'Not allowed.'; end if;
  perform lms_exam_sweep(p_exam);
  for r in select id from lms_exam_attempts where exam_id = p_exam and status <> 'in_progress' loop
    perform lms_exam_total(r.id); n := n + 1;
  end loop;
  return n;
end $$;

-- Examiner: let one student sit again (e.g. power cut at church). Their old script is removed.
create or replace function public.exam_reset(p_attempt bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not lms_attempt_teaches(p_attempt) then raise exception 'Not allowed.'; end if;
  delete from lms_exam_attempts where id = p_attempt;
end $$;

revoke all on function public.lms_exam_total(bigint), public.lms_exam_close(bigint, text), public.lms_exam_sweep(bigint) from public, anon, authenticated;
grant execute on function public.lms_exam_teaches(bigint), public.lms_attempt_teaches(bigint),
  public.exam_list(), public.exam_start(bigint, text, text), public.exam_save(bigint, bigint, int, text),
  public.exam_event(bigint, text, text), public.exam_submit(bigint), public.exam_result(bigint),
  public.exam_remark(bigint), public.exam_reset(bigint) to authenticated;
