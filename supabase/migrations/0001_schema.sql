-- ============================================================
-- NEETVerse 2.0 — schema
-- Run this file first, then 0002_policies.sql and 0003_storage.sql
-- in the Supabase SQL editor (or with `supabase db push`).
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default 'New Student',
  phone text,
  target_year int check (target_year between 2024 and 2100),
  role text not null default 'student' check (role in ('admin', 'student')),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_email_key on public.profiles (lower(email));
create index if not exists profiles_role_idx on public.profiles (role);

-- ------------------------------------------------------------
-- questions
-- ------------------------------------------------------------
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles (id) on delete set null,
  question_text text not null check (char_length(trim(question_text)) >= 10),
  question_type text not null check (question_type in ('mcq', 'assertion_reason', 'numerical')),
  subject text not null,
  chapter text not null,
  topic text,
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  options jsonb not null default '[]'::jsonb,
  correct_option text,
  correct_value numeric,
  tolerance numeric check (tolerance is null or tolerance >= 0),
  explanation text,
  marks numeric(6, 2) not null default 4 check (marks > 0),
  negative_marks numeric(6, 2) not null default 1 check (negative_marks >= 0),
  image_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint questions_answer_present check (
    (question_type = 'numerical' and correct_value is not null)
    or (question_type <> 'numerical' and correct_option is not null)
  )
);

create index if not exists questions_subject_idx on public.questions (subject);
create index if not exists questions_chapter_idx on public.questions (chapter);
create index if not exists questions_difficulty_idx on public.questions (difficulty);
create index if not exists questions_type_idx on public.questions (question_type);
create index if not exists questions_status_idx on public.questions (status);
create index if not exists questions_updated_idx on public.questions (updated_at desc);

-- ------------------------------------------------------------
-- tests
-- ------------------------------------------------------------
create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(trim(title)) >= 5),
  description text,
  instructions text,
  duration_minutes int not null default 180 check (duration_minutes > 0),
  default_marks numeric(6, 2) not null default 4 check (default_marks > 0),
  default_negative numeric(6, 2) not null default 1 check (default_negative >= 0),
  status text not null default 'draft' check (status in ('draft', 'published')),
  scheduled_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tests_status_idx on public.tests (status);
create index if not exists tests_created_idx on public.tests (created_at desc);

-- ------------------------------------------------------------
-- test_questions (ordered paper composition)
-- ------------------------------------------------------------
create table if not exists public.test_questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  position int not null default 1 check (position > 0),
  marks numeric(6, 2) not null default 4 check (marks > 0),
  negative_marks numeric(6, 2) not null default 0 check (negative_marks >= 0),
  created_at timestamptz not null default now(),
  unique (test_id, question_id)
);

create index if not exists test_questions_test_idx on public.test_questions (test_id, position);

-- ------------------------------------------------------------
-- test_attempts
-- ------------------------------------------------------------
create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'expired')),
  time_taken_seconds int check (time_taken_seconds is null or time_taken_seconds >= 0),
  created_at timestamptz not null default now(),
  unique (student_id, test_id)
);

create index if not exists attempts_student_idx on public.test_attempts (student_id);
create index if not exists attempts_test_idx on public.test_attempts (test_id);
create index if not exists attempts_status_idx on public.test_attempts (status);

-- ------------------------------------------------------------
-- student_answers (autosaved per question)
-- ------------------------------------------------------------
create table if not exists public.student_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected_option text,
  numerical_value numeric,
  is_marked boolean not null default false,
  visited boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create index if not exists answers_attempt_idx on public.student_answers (attempt_id);

-- ------------------------------------------------------------
-- results (one per attempt)
-- ------------------------------------------------------------
create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.test_attempts (id) on delete cascade,
  test_id uuid not null references public.tests (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  correct_count int not null default 0,
  incorrect_count int not null default 0,
  unattempted_count int not null default 0,
  total_questions int not null default 0,
  score numeric(8, 2) not null default 0,
  max_score numeric(8, 2) not null default 0,
  percentage numeric(5, 2) not null default 0,
  accuracy numeric(5, 2) not null default 0,
  subject_breakdown jsonb not null default '[]'::jsonb,
  time_taken_seconds int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists results_student_idx on public.results (student_id, created_at desc);
create index if not exists results_test_idx on public.results (test_id);

-- ------------------------------------------------------------
-- activity_log (dashboard feed)
-- ------------------------------------------------------------
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default 'System',
  action text not null,
  entity text,
  entity_id text,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists activity_created_idx on public.activity_log (created_at desc);

-- ------------------------------------------------------------
-- question_images (library for the photo upload screen)
-- ------------------------------------------------------------
create table if not exists public.question_images (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  path text not null,
  url text not null,
  size int,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- updated_at trigger
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists questions_updated_at on public.questions;
create trigger questions_updated_at before update on public.questions
  for each row execute function public.set_updated_at();

drop trigger if exists tests_updated_at on public.tests;
create trigger tests_updated_at before update on public.tests
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- new auth user -> profile row
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- helpers
-- ------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- A student may edit their own profile, but only an admin may change roles.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only administrators can change roles';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_role_guard on public.profiles;
create trigger profiles_role_guard before update on public.profiles
  for each row execute function public.guard_profile_role();

-- ------------------------------------------------------------
-- server-side scoring: never trust the browser with marks
-- ------------------------------------------------------------
create or replace function public.submit_attempt(p_attempt_id uuid)
returns public.results
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_result public.results;
  v_time int;
begin
  select * into v_attempt from public.test_attempts where id = p_attempt_id;
  if v_attempt.id is null then
    raise exception 'Attempt not found';
  end if;
  if v_attempt.student_id <> auth.uid() then
    raise exception 'This attempt belongs to another student';
  end if;

  if v_attempt.status <> 'in_progress' then
    select * into v_result from public.results where attempt_id = p_attempt_id;
    return v_result;
  end if;

  v_time := greatest(1, extract(epoch from (now() - v_attempt.started_at))::int);

  update public.test_attempts
     set status = 'submitted', submitted_at = now(), time_taken_seconds = v_time
   where id = p_attempt_id;

  with base as (
    select tq.question_id,
           coalesce(tq.marks, 0) as marks,
           abs(coalesce(tq.negative_marks, 0)) as penalty,
           q.subject,
           q.question_type,
           q.correct_option,
           q.correct_value,
           coalesce(q.tolerance, 0) as tolerance,
           sa.selected_option,
           sa.numerical_value
      from public.test_questions tq
      join public.questions q on q.id = tq.question_id
      left join public.student_answers sa
             on sa.attempt_id = p_attempt_id and sa.question_id = tq.question_id
     where tq.test_id = v_attempt.test_id
  ),
  scored as (
    select base.*,
           case when question_type = 'numerical'
                then numerical_value is not null
                else selected_option is not null end as answered,
           case when question_type = 'numerical'
                then (numerical_value is not null
                      and abs(numerical_value - correct_value) <= tolerance)
                else (selected_option is not null
                      and selected_option = correct_option) end as is_correct
      from base
  ),
  deltas as (
    select scored.*,
           case when not answered then 0
                when is_correct then marks
                else -penalty end as delta
      from scored
  ),
  totals as (
    select count(*)::int as total,
           count(*) filter (where answered and is_correct)::int as correct,
           count(*) filter (where answered and not is_correct)::int as incorrect,
           count(*) filter (where not answered)::int as unattempted,
           coalesce(sum(delta), 0) as score,
           coalesce(sum(marks), 0) as max_score
      from deltas
  ),
  subjects as (
    select coalesce(
             jsonb_agg(
               jsonb_build_object(
                 'subject', subject,
                 'correct', correct,
                 'incorrect', incorrect,
                 'unattempted', unattempted,
                 'score', score,
                 'max', max_marks,
                 'percentage', case when max_marks > 0
                                    then round(greatest(score, 0) / max_marks * 100, 1)
                                    else 0 end
               ) order by subject
             ),
             '[]'::jsonb
           ) as breakdown
      from (
        select subject,
               count(*) filter (where answered and is_correct)::int as correct,
               count(*) filter (where answered and not is_correct)::int as incorrect,
               count(*) filter (where not answered)::int as unattempted,
               coalesce(sum(delta), 0) as score,
               coalesce(sum(marks), 0) as max_marks
          from deltas
         group by subject
      ) per_subject
  )
  insert into public.results (
    attempt_id, test_id, student_id, correct_count, incorrect_count, unattempted_count,
    total_questions, score, max_score, percentage, accuracy, subject_breakdown, time_taken_seconds
  )
  select p_attempt_id,
         v_attempt.test_id,
         v_attempt.student_id,
         totals.correct,
         totals.incorrect,
         totals.unattempted,
         totals.total,
         totals.score,
         totals.max_score,
         case when totals.max_score > 0
              then least(100, greatest(0, round(totals.score / totals.max_score * 100, 1)))
              else 0 end,
         case when (totals.correct + totals.incorrect) > 0
              then round(totals.correct::numeric / (totals.correct + totals.incorrect) * 100, 1)
              else 0 end,
         subjects.breakdown,
         v_time
    from totals, subjects
  on conflict (attempt_id) do update
     set score = excluded.score,
         max_score = excluded.max_score,
         percentage = excluded.percentage,
         accuracy = excluded.accuracy,
         correct_count = excluded.correct_count,
         incorrect_count = excluded.incorrect_count,
         unattempted_count = excluded.unattempted_count,
         subject_breakdown = excluded.subject_breakdown,
         time_taken_seconds = excluded.time_taken_seconds
  returning * into v_result;

  return v_result;
end;
$$;

-- ------------------------------------------------------------
-- student overview for the admin roster
-- ------------------------------------------------------------
create or replace view public.student_overview
with (security_invoker = true) as
select p.id,
       p.full_name,
       p.email,
       p.role,
       p.target_year,
       p.created_at,
       coalesce(a.attempts, 0) as attempts,
       coalesce(r.average_score, 0) as average_score
  from public.profiles p
  left join (
    select student_id, count(*) filter (where status <> 'in_progress') as attempts
      from public.test_attempts
     group by student_id
  ) a on a.student_id = p.id
  left join (
    select student_id, round(avg(percentage), 1) as average_score
      from public.results
     group by student_id
  ) r on r.student_id = p.id
 where p.role = 'student';

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
