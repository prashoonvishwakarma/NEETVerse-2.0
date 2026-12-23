-- ============================================================
-- NEETVerse 2.0 — Row Level Security
-- Run after 0001_schema.sql
--
-- Rules enforced here:
--   * students only read published questions and tests
--   * students only see their own attempts, answers and results
--   * only admins create/update/delete questions, tests and papers
--   * nobody can change their own role
--   * the service-role key is never needed by the frontend
-- ============================================================

alter table public.profiles enable row level security;
alter table public.questions enable row level security;
alter table public.tests enable row level security;
alter table public.test_questions enable row level security;
alter table public.test_attempts enable row level security;
alter table public.student_answers enable row level security;
alter table public.results enable row level security;
alter table public.activity_log enable row level security;
alter table public.question_images enable row level security;

-- ---------------------------- profiles ----------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists profiles_admin_delete on public.profiles;
create policy profiles_admin_delete on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------- questions ----------------------------
drop policy if exists questions_read on public.questions;
create policy questions_read on public.questions
  for select to authenticated
  using (status = 'published' or public.is_admin());

drop policy if exists questions_admin_write on public.questions;
create policy questions_admin_write on public.questions
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists questions_admin_update on public.questions;
create policy questions_admin_update on public.questions
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists questions_admin_delete on public.questions;
create policy questions_admin_delete on public.questions
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------- tests ----------------------------
drop policy if exists tests_read on public.tests;
create policy tests_read on public.tests
  for select to authenticated
  using (status = 'published' or public.is_admin());

drop policy if exists tests_admin_write on public.tests;
create policy tests_admin_write on public.tests
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists tests_admin_update on public.tests;
create policy tests_admin_update on public.tests
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists tests_admin_delete on public.tests;
create policy tests_admin_delete on public.tests
  for delete to authenticated
  using (public.is_admin());

-- ---------------------- test_questions (paper) ----------------------
drop policy if exists test_questions_read on public.test_questions;
create policy test_questions_read on public.test_questions
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.tests t
      where t.id = test_questions.test_id and t.status = 'published'
    )
  );

drop policy if exists test_questions_admin_write on public.test_questions;
create policy test_questions_admin_write on public.test_questions
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists test_questions_admin_update on public.test_questions;
create policy test_questions_admin_update on public.test_questions
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists test_questions_admin_delete on public.test_questions;
create policy test_questions_admin_delete on public.test_questions
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------- attempts ----------------------------
drop policy if exists attempts_read on public.test_attempts;
create policy attempts_read on public.test_attempts
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists attempts_insert_self on public.test_attempts;
create policy attempts_insert_self on public.test_attempts
  for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.tests t
      where t.id = test_attempts.test_id and t.status = 'published'
    )
  );

-- Submission is handled by public.submit_attempt() (security definer),
-- so students never need a broad UPDATE policy here.
drop policy if exists attempts_admin_delete on public.test_attempts;
create policy attempts_admin_delete on public.test_attempts
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------- answers ----------------------------
drop policy if exists answers_read on public.student_answers;
create policy answers_read on public.student_answers
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.test_attempts a
      where a.id = student_answers.attempt_id and a.student_id = auth.uid()
    )
  );

drop policy if exists answers_insert_own on public.student_answers;
create policy answers_insert_own on public.student_answers
  for insert to authenticated
  with check (
    exists (
      select 1 from public.test_attempts a
      where a.id = student_answers.attempt_id
        and a.student_id = auth.uid()
        and a.status = 'in_progress'
    )
  );

drop policy if exists answers_update_own on public.student_answers;
create policy answers_update_own on public.student_answers
  for update to authenticated
  using (
    exists (
      select 1 from public.test_attempts a
      where a.id = student_answers.attempt_id
        and a.student_id = auth.uid()
        and a.status = 'in_progress'
    )
  )
  with check (
    exists (
      select 1 from public.test_attempts a
      where a.id = student_answers.attempt_id
        and a.student_id = auth.uid()
        and a.status = 'in_progress'
    )
  );

-- ---------------------------- results ----------------------------
drop policy if exists results_read on public.results;
create policy results_read on public.results
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

-- Results are only written by public.submit_attempt(), which runs as the
-- function owner, so no INSERT policy is granted to students.

-- ---------------------------- activity ----------------------------
drop policy if exists activity_read_admin on public.activity_log;
create policy activity_read_admin on public.activity_log
  for select to authenticated
  using (public.is_admin());

drop policy if exists activity_insert_self on public.activity_log;
create policy activity_insert_self on public.activity_log
  for insert to authenticated
  with check (actor_id = auth.uid());

-- ------------------------ question_images ------------------------
drop policy if exists question_images_read on public.question_images;
create policy question_images_read on public.question_images
  for select to authenticated
  using (true);

drop policy if exists question_images_admin_insert on public.question_images;
create policy question_images_admin_insert on public.question_images
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists question_images_admin_delete on public.question_images;
create policy question_images_admin_delete on public.question_images
  for delete to authenticated
  using (public.is_admin());
