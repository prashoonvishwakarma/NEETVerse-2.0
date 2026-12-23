# NEETVerse 2.0

A complete NEET UG preparation platform: question creation and management, photo
uploads, test building, a NEET-style exam interface, automatic evaluation and
performance analytics — with separate admin and student experiences.

Built with **React 19 + Vite**, **Supabase** (Auth, Postgres, Storage),
**React Router** and **Lucide** icons. No UI framework: the design system is
hand-written CSS with light and dark themes.

---

## Quick start

```bash
npm install
npm run dev
```

The app runs immediately in **demo mode**: a self-contained store in
`localStorage` seeded with 19 questions, 4 tests, 5 students and real attempts.
Every screen and workflow is usable without any backend.

Demo accounts:

| Role    | Email                  | Password      |
| ------- | ---------------------- | ------------- |
| Admin   | `admin@neetverse.app`  | `Admin@123`   |
| Student | `aarav@neetverse.app`  | `Student@123` |

You can also sign up a new student account. Demo data can be reset from
**Settings → Reset demo data**.

Production build:

```bash
npm run build
npm run preview
```

---

## Connecting Supabase (production mode)

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run these files in order:
   - `supabase/migrations/0001_schema.sql`
   - `supabase/migrations/0002_policies.sql`
   - `supabase/migrations/0003_storage.sql`
   - `supabase/migrations/0004_pdf_module.sql`
3. Copy `.env.example` to `.env` and fill in:
   ```
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon public key>
   ```
4. Restart the dev server. The app switches to Supabase automatically and the
   top bar badge changes from **Demo data** to **Supabase**. No code changes are
   required.
5. **Authentication → Providers → Email**: keep Email enabled. For a quick local
   start you can turn *Confirm email* off; with it on, users must click the
   confirmation link before signing in.
6. Create the first admin:
   - Sign up normally in the app (new accounts are students).
   - In SQL Editor run:
     ```sql
     update public.profiles set role = 'admin' where email = 'you@example.com';
     ```
   - Sign out and sign back in. The admin workspace appears.
7. **Storage**: the migrations create a public `question-images` bucket (5 MB,
   images only) and a private `question-pdfs` bucket (25 MB, application/pdf).
   If you create them by hand, use exactly those names and keep the PDF bucket
   private — the app reads PDFs through short-lived signed URLs.

### What stays manual

- Supabase project creation and the SQL migrations above.
- The first admin promotion (step 6).
- Auth email templates and SMTP if you want branded password-reset mail.

Everything else — questions, tests, attempts, scoring, RLS-protected reads — is
implemented in the app and the migrations.

---

## Features

**Question Creator** — MCQ (4 options by default, add up to 5, remove down to 2),
multiple-select (one or more correct options), assertion–reason with the standard
four interpretations, and numerical questions with an accepted tolerance. Each question carries subject, chapter, topic,
difficulty, marks, negative marks, explanation and an optional image. Save as
draft or publish. On desktop options sit in a strict 2×2 grid (A|B over C|D); on
mobile they stack in one column.

**Question Bank** — search, filter by subject / chapter / difficulty / type /
status, preview, edit, delete with confirmation, bulk selection and deletion,
pagination, and a live total count.

**Photo Upload** — drag-and-drop multi-file upload with per-file status, an
overall progress bar, type and size validation, a reusable image library, copy
URL, remove, and "Use in question" which opens the creator with the image
pre-filled.

**PDF Studio** — upload one or several question papers, keep them in a library,
read them inside the app and turn them into questions.

- *Library*: every PDF is stored (Supabase Storage in production, IndexedDB in
  demo mode) with its size, page count and how many questions came out of it.
  Files can be reopened, re-extracted or removed.
- *Viewer*: page navigation, zoom, fit-to-width and arrow-key control, rendered
  with pdf.js at device pixel ratio.
- *Extraction*: the text layer is read directly; a page with no text layer (a
  scan) is rendered and read with Tesseract OCR, loaded on demand. A heuristic
  parser recognises numbered questions, inline or stacked options, `(A)` or
  `(1)` numbering, `Ans.` / `Answer:` / `Correct Answer:` keys, multi-answer
  keys (`Ans. (A), (B), (D)`), numerical answers, assertion–reason sets and
  solutions, and normalises common symbols (`->`, `<=`, `x10^8`, `sqrt`,
  `micro`, Greek names) to their Unicode forms.
- *Review*: nothing is saved until you approve it. Each question can be edited,
  retyped (MCQ / multiple-select / assertion–reason / numerical), re-tagged by
  subject, chapter, difficulty and marks, or discarded, and the defaults bar
  retags the whole paper at once.
- *Duplicates*: every question carries a hash of its normalised text. Questions
  already in the bank are flagged, arrive unticked, and are skipped again at
  insert time — so the same paper uploaded twice cannot double the bank.
- Imported questions land in the bank as drafts.

**Test Builder** — title, description, duration, schedule, per-question marks and
negative marks, instructions, question picker filtered by the same facets as the
bank, reordering, live paper summary, preview (question paper and answer key),
save draft and publish.

**Exam interface** — countdown timer with warning states, question palette with
five states (not visited / not answered / answered / marked / answered and
marked), mark for review, clear response, previous/next, autosave of every
answer, submission summary and confirmation, and automatic submission when the
timer hits zero.

**Results & Analytics** — server-side scoring with negative marking, correct /
incorrect / unattempted counts, total and percentage, accuracy, time taken and
subject-wise breakdown. Students see only their own results (enforced by RLS);
admins see the whole cohort, can filter by test or student and export CSV.

**Auth** — login, signup, logout, forgot password, password reset, persistent
sessions, protected routes and role-based routing. Admin-only pages redirect
students to their own dashboard.

**Theme** — dark and light themes with the toggle showing only a moon in dark
mode and only a sun in light mode. The choice is stored in `localStorage` and
applied before first paint by the root element.

---

## Project structure

```
src/
├── components/
│   ├── charts.jsx              # dependency-free SVG bar / donut / line charts
│   ├── ui.jsx                  # Button, Card, Field, Modal, Badge, Pagination…
│   ├── layout/                 # AppLayout, ProtectedRoute, ThemeToggle
│   ├── questions/              # QuestionForm, QuestionPreview
│   ├── pdf/                    # PdfViewer (canvas renderer)
│   ├── tests/                  # QuestionPicker, TestPreview
│   └── exam/                   # (exam UI lives in pages/student/TakeTest)
├── context/                    # AuthContext, ThemeContext, ToastContext
├── data/
│   ├── db.js                   # picks the Supabase or demo adapter
│   ├── supabaseDb.js           # real queries + RPC against Postgres
│   ├── demoDb.js               # localStorage implementation
│   ├── seed.js                 # demo dataset
│   └── evaluate.js             # shared scoring helper (demo mode)
├── lib/                        # constants, utils, Supabase client, pdf.js +
│                               # OCR extraction, question parser, duplicates
├── pages/
│   ├── auth/                   # Login, Signup, ForgotPassword, ResetPassword
│   ├── admin/                  # Dashboard, QuestionBank, Tests, Results…
│   ├── student/                # Dashboard, AvailableTests, TakeTest, MyResults
│   └── Settings.jsx
├── styles/index.css            # design tokens + all component styles
├── App.jsx                     # routes
└── main.jsx                    # providers
supabase/migrations/            # schema, RLS policies, storage bucket
```

Every page talks to the app only through `src/data/db.js`, so the same UI runs
against Supabase or the demo store.

---

## Database

| Table              | Purpose                                                        |
| ------------------ | -------------------------------------------------------------- |
| `profiles`         | 1:1 with `auth.users`, holds `role` (`admin` / `student`)      |
| `questions`        | question text, type, subject/chapter/topic, options, answer, `correct_options` (multiple select), `content_hash` (duplicate check) |
| `tests`            | paper metadata, duration, default marking, status, schedule    |
| `test_questions`   | ordered paper composition with per-question marks              |
| `test_attempts`    | one row per student per test, unique on `(student_id, test_id)`|
| `student_answers`  | autosaved answers, unique on `(attempt_id, question_id)`       |
| `results`          | one row per attempt, unique on `attempt_id`                    |
| `activity_log`     | dashboard feed                                                 |
| `question_images`  | image library metadata for the upload screen                   |
| `pdf_documents`    | the PDF library: name, storage path, pages, imported count     |

All primary keys are UUIDs, foreign keys cascade on delete, `updated_at` is
maintained by a trigger, and there are indexes on the columns used for filtering
(`subject`, `chapter`, `difficulty`, `status`, `student_id`, `test_id`).

`student_overview` is a view that joins profiles, attempts and results for the
admin roster.

### Scoring

`public.submit_attempt(attempt_id)` evaluates the paper **inside Postgres**:
correct answers add marks, wrong answers subtract the question's negative marks,
unattempted questions score zero, numerical answers are compared with tolerance,
and the subject breakdown is aggregated into JSON. The function is
`security definer` and verifies the caller owns the attempt, so the browser can
never award itself marks.

### Row Level Security

- `profiles`: a user reads and updates their own row; admins read all. A trigger
  blocks role changes unless the caller is already an admin.
- `questions`, `tests`, `test_questions`: readable when published, or by admins;
  writes are admin-only.
- `test_attempts`, `student_answers`, `results`: a student sees only rows tied to
  their own `auth.uid()`; admins see everything.
- `activity_log`: admin read, self insert.
- Storage: public read of `question-images`, admin-only upload/update/delete.

The frontend only ever receives the anon (public) key. The service-role key is
never used in this codebase.

---

## Known limitations

- **Extraction is heuristic.** Two-column layouts and equations exported as
  vector drawings can interleave or lose symbols; the review screen exists for
  exactly that. Figures and diagrams inside a PDF are not carried over as
  images — attach those from Photo Upload.
- **Duplicate detection is text-based.** Two questions with the same wording but
  different options count as one; a reworded copy is treated as new.
- **OCR covers English text only** and needs a network connection the first time
  (Tesseract loads its language data on demand). A very poor scan may read as
  nothing; the app says so instead of guessing.
- Demo mode keeps everything in `localStorage`, including images (kept under
  1.4 MB each) and passwords for the seeded accounts. It exists for exploring the
  product; production mode is Supabase.
- Email delivery, SMTP templates and confirmation settings are configured in the
  Supabase dashboard, not in the app.
- One attempt per student per test is enforced by a unique constraint; there is
  no re-attempt or "best of two" logic.
- Charts are simple SVG components; there is no export to PNG/PDF beyond the CSV
  export on the results page.

## Scripts

| Command           | Description                     |
| ----------------- | ------------------------------- |
| `npm run dev`     | Start the Vite dev server       |
| `npm run build`   | Production build into `dist/`   |
| `npm run preview` | Serve the production build      |
| `npm run lint`    | Run oxlint over the source      |
