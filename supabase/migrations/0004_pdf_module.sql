-- ============================================================
-- NEETVerse 2.0 — PDF module, duplicates and multiple-select
-- Run after 0001_schema.sql, 0002_policies.sql and 0003_storage.sql.
--
-- Adds, without touching existing rows:
--   * the multiple_select question type + correct_options column
--   * a content_hash used to stop duplicate questions
--   * selected_options on student answers (multiple-select attempts)
--   * pdf_documents (the PDF library) + a private question-pdfs bucket
--   * an updated submit_attempt() that scores multiple-select questions
-- ============================================================

-- ------------------------- question types -------------------------
alter table public.questions drop constraint if exists questions_question_type_check;
alter table public.questions
  add constraint questions_question_type_check
  check (question_type in ('mcq', 'multiple_select', 'assertion_reason', 'numerical'));

alter table public.questions
  add column if not exists correct_options jsonb not null default '[]'::jsonb;

alter table public.questions
  add column if not exists content_hash text;

create unique index if not exists questions_content_hash_key
  on public.questions (content_hash)
  where content_hash is not null;

alter table public.questions drop constraint if exists questions_answer_present;
alter table public.questions
  add constraint questions_answer_present check (
    (question_type = 'numerical' and correct_value is not null)
    or (question_type = 'multiple_select' and jsonb_array_length(correct_options) >= 1)
    or (question_type in ('mcq', 'assertion_reason') and correct_option is not null)
  );

-- ------------------------- student answers -------------------------
alter table public.student_answers
  add column if not exists selected_options jsonb not null default '[]'::jsonb;

-- ------------------------- PDF library -------------------------
create table if not exists public.pdf_documents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  path text not null,
  size int,
  page_count int,
  imported_count int not null default 0,
  last_extracted_at timestamptz,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists pdf_documents_created_idx
  on public.pdf_documents (created_at desc);

alter table public.pdf_documents enable row level security;

drop policy if exists pdf_documents_admin_read on public.pdf_documents;
create policy pdf_documents_admin_read on public.pdf_documents
  for select to authenticated
  using (public.is_admin());

drop policy if exists pdf_documents_admin_insert on public.pdf_documents;
create policy pdf_documents_admin_insert on public.pdf_documents
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists pdf_documents_admin_update on public.pdf_documents;
create policy pdf_documents_admin_update on public.pdf_documents
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists pdf_documents_admin_delete on public.pdf_documents;
create policy pdf_documents_admin_delete on public.pdf_documents
  for delete to authenticated
  using (public.is_admin());

-- ------------------------- private PDF bucket -------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'question-pdfs',
  'question-pdfs',
  false,
  26214400,
  array['application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists question_pdfs_admin_read on storage.objects;
create policy question_pdfs_admin_read on storage.objects
  for select to authenticated
  using (bucket_id = 'question-pdfs' and public.is_admin());

drop policy if exists question_pdfs_admin_write on storage.objects;
create policy question_pdfs_admin_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-pdfs' and public.is_admin());

drop policy if exists question_pdfs_admin_update on storage.objects;
create policy question_pdfs_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'question-pdfs' and public.is_admin())
  with check (bucket_id = 'question-pdfs' and public.is_admin());

drop policy if exists question_pdfs_admin_delete on storage.objects;
create policy question_pdfs_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-pdfs' and public.is_admin());

-- ------------------------- scoring with multiple select -------------------------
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
           q.correct_options,
           q.correct_value,
           coalesce(q.tolerance, 0) as tolerance,
           sa.selected_option,
           coalesce(sa.selected_options, '[]'::jsonb) as selected_options,
           sa.numerical_value
      from public.test_questions tq
      join public.questions q on q.id = tq.question_id
      left join public.student_answers sa
             on sa.attempt_id = p_attempt_id and sa.question_id = tq.question_id
     where tq.test_id = v_attempt.test_id
  ),
  scored as (
    select base.*,
           case
             when question_type = 'numerical' then numerical_value is not null
             when question_type = 'multiple_select' then jsonb_array_length(selected_options) > 0
             else selected_option is not null
           end as answered,
           case
             when question_type = 'numerical'
               then (numerical_value is not null and abs(numerical_value - correct_value) <= tolerance)
             when question_type = 'multiple_select'
               then (
                 jsonb_array_length(selected_options) > 0
                 and (
                   select coalesce(array_agg(value order by value), '{}')
                     from jsonb_array_elements_text(selected_options) as value
                 ) = (
                   select coalesce(array_agg(value order by value), '{}')
                     from jsonb_array_elements_text(correct_options) as value
                 )
               )
             else (selected_option is not null and selected_option = correct_option)
           end as is_correct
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
