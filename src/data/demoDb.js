import { createSeedState } from './seed';
import { hashQuestionText } from '../lib/duplicates';
import { deleteFile, getFile, putFile } from './fileStore';
import { evaluateAttempt } from './evaluate';
import { uid, sortByDateDesc, validateEmail } from '../lib/utils';

const KEY = 'neetverse.demo.v1';
const SESSION_KEY = 'neetverse.demo.session';

const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));

function computeResults(state) {
  const submitted = state.attempts.filter((a) => a.status === 'submitted' || a.status === 'expired');
  submitted.forEach((attempt) => {
    if (state.results.some((r) => r.attempt_id === attempt.id)) return;
    const test = state.tests.find((t) => t.id === attempt.test_id);
    if (!test) return;
    const links = state.test_questions
      .filter((l) => l.test_id === test.id)
      .sort((a, b) => a.position - b.position);
    const answers = state.answers.filter((a) => a.attempt_id === attempt.id);
    state.results.push({
      id: uid('res'),
      ...evaluateAttempt({ attempt, test, links, questions: state.questions, answers }),
    });
  });
  return state;
}

function read() {
  let state;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = JSON.parse(raw);
  } catch {
    state = null;
  }
  if (state && !Array.isArray(state.documents)) state.documents = [];
  if (!state) {
    state = createSeedState();
    computeResults(state);
    write(state);
  }
  return computeResults(state);
}

function write(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    throw new Error('Browser storage is full. Remove a few demo images and try again.');
  }
}

function currentUser() {
  const id = localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  const { users } = read();
  return users.find((u) => u.id === id) || null;
}

function requireUser() {
  const user = currentUser();
  if (!user) throw new Error('You are not signed in.');
  return user;
}

function requireAdmin() {
  const user = requireUser();
  if (user.role !== 'admin') throw new Error('Only administrators can do that.');
  return user;
}

function publicProfile(user) {
  if (!user) return null;
  const { password: _password, ...rest } = user;
  return rest;
}

function logActivity(state, actor, action, entity, entityId, detail) {
  state.activity.unshift({
    id: uid('act'),
    actor_name: actor?.full_name || 'System',
    action,
    entity,
    entity_id: entityId,
    detail,
    created_at: new Date().toISOString(),
  });
  state.activity = state.activity.slice(0, 60);
}

function filterQuestions(questions, filters = {}) {
  const { search, subject, chapter, topic, difficulty, type, status } = filters;
  const term = String(search || '').trim().toLowerCase();
  return questions.filter((q) => {
    if (subject && q.subject !== subject) return false;
    if (chapter && q.chapter !== chapter) return false;
    if (topic && q.topic !== topic) return false;
    if (difficulty && q.difficulty !== difficulty) return false;
    if (type && q.question_type !== type) return false;
    if (status && q.status !== status) return false;
    if (term) {
      const hay = `${q.question_text} ${q.subject} ${q.chapter} ${q.topic || ''} ${q.explanation || ''}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });
}

function withTestCounts(state, test) {
  const links = state.test_questions.filter((l) => l.test_id === test.id);
  const attempts = state.attempts.filter((a) => a.test_id === test.id);
  const marks = links.reduce((sum, l) => sum + Number(l.marks ?? test.default_marks), 0);
  return {
    ...test,
    question_count: links.length,
    total_marks: marks,
    attempt_count: attempts.filter((a) => a.status !== 'in_progress').length,
    in_progress_count: attempts.filter((a) => a.status === 'in_progress').length,
  };
}

const demoAuth = {
  async getSession() {
    await wait(30);
    const user = currentUser();
    return user ? publicProfile(user) : null;
  },

  async signIn({ email, password }) {
    await wait(260);
    const { users } = read();
    const user = users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!user || user.password !== password) {
      throw new Error('Incorrect email or password.');
    }
    localStorage.setItem(SESSION_KEY, user.id);
    return publicProfile(user);
  },

  async signUp({ email, password, full_name }) {
    await wait(300);
    const clean = String(email).trim().toLowerCase();
    if (!validateEmail(clean)) throw new Error('Enter a valid email address.');
    if (String(password || '').length < 8) throw new Error('Password must be at least 8 characters.');
    const state = read();
    if (state.users.some((u) => u.email.toLowerCase() === clean)) {
      throw new Error('An account with this email already exists.');
    }
    const user = {
      id: uid('usr'),
      email: clean,
      password,
      full_name: String(full_name || '').trim() || 'New Student',
      phone: null,
      target_year: 2027,
      role: 'student',
      created_at: new Date().toISOString(),
    };
    state.users.push(user);
    logActivity(state, user, 'joined NEETVerse', 'profile', user.id, user.full_name);
    write(state);
    localStorage.setItem(SESSION_KEY, user.id);
    return publicProfile(user);
  },

  async signOut() {
    await wait(60);
    localStorage.removeItem(SESSION_KEY);
  },

  async resetPassword(email) {
    await wait(300);
    const { users } = read();
    const user = users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!user) throw new Error('No account found with that email.');
    return `Demo mode: no email is sent. Sign in with ${user.email} using the demo password.`;
  },

  async updatePassword(password) {
    await wait(200);
    if (String(password || '').length < 8) throw new Error('Password must be at least 8 characters.');
    const state = read();
    const me = requireUser();
    const user = state.users.find((u) => u.id === me.id);
    user.password = password;
    write(state);
  },

  async updateProfile(patch) {
    await wait(180);
    const state = read();
    const me = requireUser();
    const user = state.users.find((u) => u.id === me.id);
    Object.assign(user, patch);
    write(state);
    return publicProfile(user);
  },

  resetDemoData() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(SESSION_KEY);
  },
};

export const demoDb = {
  mode: 'demo',
  auth: demoAuth,

  resetDemoData() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(SESSION_KEY);
  },

  questions: {
    async list(filters = {}) {
      await wait();
      const state = read();
      const page = Math.max(1, Number(filters.page) || 1);
      const pageSize = Number(filters.pageSize) || 8;
      const filtered = sortByDateDesc(filterQuestions(state.questions, filters), 'updated_at');
      const start = (page - 1) * pageSize;
      return {
        rows: filtered.slice(start, start + pageSize),
        total: filtered.length,
        page,
        pageSize,
      };
    },

    async all(filters = {}) {
      await wait(60);
      const state = read();
      return sortByDateDesc(filterQuestions(state.questions, filters), 'updated_at');
    },

    async get(id) {
      await wait(50);
      return read().questions.find((q) => q.id === id) || null;
    },

    async save(payload) {
      await wait(180);
      const state = read();
      const me = requireAdmin();
      const now = new Date().toISOString();
      if (payload.id) {
        const index = state.questions.findIndex((q) => q.id === payload.id);
        if (index === -1) throw new Error('Question not found.');
        state.questions[index] = { ...state.questions[index], ...payload, updated_at: now };
        write(state);
        return state.questions[index];
      }
      const question = {
        ...payload,
        correct_options: payload.correct_options || [],
        content_hash: await hashQuestionText(payload.question_text),
        id: uid('q'),
        created_by: me.id,
        created_at: now,
        updated_at: now,
      };
      state.questions.unshift(question);
      logActivity(
        state,
        me,
        payload.status === 'published' ? 'published question' : 'saved question draft',
        'question',
        question.id,
        question.topic || question.chapter
      );
      write(state);
      return question;
    },

    async remove(ids) {
      await wait(150);
      const state = read();
      const me = requireAdmin();
      const set = new Set(ids);
      state.questions = state.questions.filter((q) => !set.has(q.id));
      state.test_questions = state.test_questions.filter((l) => !set.has(l.question_id));
      logActivity(state, me, 'deleted questions', 'question', null, `${ids.length} question(s)`);
      write(state);
    },

    async importMany(questions) {
      await wait(300);
      const state = read();
      const me = requireAdmin();
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error('Nothing selected to import.');
      }
      const now = new Date().toISOString();
      const existing = new Set(
        await Promise.all(
          state.questions.map((row) => row.content_hash || hashQuestionText(row.question_text))
        )
      );
      const accepted = [];
      let skipped = 0;
      for (const question of questions) {
        const hash = question.content_hash || (await hashQuestionText(question.question_text));
        if (hash && existing.has(hash)) {
          skipped += 1;
          continue;
        }
        if (hash) existing.add(hash);
        accepted.push({ ...question, content_hash: hash });
      }
      if (!accepted.length) {
        return { rows: [], skipped };
      }
      const created = accepted.map((question) => ({
        question_text: question.question_text,
        question_type: question.question_type,
        subject: question.subject,
        chapter: question.chapter,
        topic: question.topic || null,
        difficulty: question.difficulty || 'medium',
        options: question.question_type === 'numerical' ? [] : question.options || [],
        correct_option: question.question_type === 'numerical' ? null : question.correct_option,
        correct_options: question.question_type === 'multiple_select' ? question.correct_options || [] : [],
        correct_value: question.question_type === 'numerical' ? Number(question.correct_value) : null,
        tolerance: question.question_type === 'numerical' ? Number(question.tolerance || 0) : null,
        explanation: question.explanation || null,
        marks: Number(question.marks) || 4,
        negative_marks: Math.abs(Number(question.negative_marks) || 0),
        image_url: question.image_url || null,
        status: question.status === 'published' ? 'published' : 'draft',
        content_hash: question.content_hash || null,
        id: uid('q'),
        created_by: me.id,
        created_at: now,
        updated_at: now,
      }));
      state.questions = [...created, ...state.questions];
      logActivity(
        state,
        me,
        'imported questions from a PDF',
        'question',
        null,
        `${created.length} question(s)`
      );
      write(state);
      return { rows: created, skipped };
    },

    async hashes() {
      await wait(40);
      const { questions } = read();
      const list = await Promise.all(
        questions.map((row) => row.content_hash || hashQuestionText(row.question_text))
      );
      return list.filter(Boolean);
    },

    async counts() {
      await wait(50);
      const { questions } = read();
      const bySubject = {};
      questions.forEach((q) => {
        bySubject[q.subject] = (bySubject[q.subject] || 0) + 1;
      });
      return {
        total: questions.length,
        published: questions.filter((q) => q.status === 'published').length,
        drafts: questions.filter((q) => q.status === 'draft').length,
        bySubject,
      };
    },
  },

  tests: {
    async list({ status } = {}) {
      await wait();
      const state = read();
      const rows = state.tests
        .filter((t) => (status ? t.status === status : true))
        .map((t) => withTestCounts(state, t));
      return sortByDateDesc(rows, 'created_at');
    },

    async get(id) {
      await wait(60);
      const state = read();
      const test = state.tests.find((t) => t.id === id);
      if (!test) return null;
      const links = state.test_questions
        .filter((l) => l.test_id === id)
        .sort((a, b) => a.position - b.position);
      const questions = links
        .map((link) => {
          const question = state.questions.find((q) => q.id === link.question_id);
          return question ? { ...question, marks: link.marks, negative_marks: link.negative_marks, position: link.position } : null;
        })
        .filter(Boolean);
      return { ...withTestCounts(state, test), questions };
    },

    async save({ questionIds = [], links: markLinks, ...payload }) {
      await wait(200);
      const state = read();
      const me = requireAdmin();
      const now = new Date().toISOString();
      let test;
      if (payload.id) {
        const index = state.tests.findIndex((t) => t.id === payload.id);
        if (index === -1) throw new Error('Test not found.');
        test = { ...state.tests[index], ...payload, updated_at: now };
        state.tests[index] = test;
      } else {
        test = {
          ...payload,
          id: uid('test'),
          created_by: me.id,
          created_at: now,
          updated_at: now,
        };
        state.tests.unshift(test);
      }
      state.test_questions = state.test_questions.filter((l) => l.test_id !== test.id);
      const rows = markLinks?.length
        ? markLinks
        : questionIds.map((questionId) => ({ question_id: questionId }));
      rows.forEach((row, index) => {
        state.test_questions.push({
          id: uid('tq'),
          test_id: test.id,
          question_id: row.question_id,
          position: index + 1,
          marks: Number(row.marks ?? test.default_marks) || 4,
          negative_marks: Number(row.negative_marks ?? test.default_negative) || 0,
        });
      });
      logActivity(
        state,
        me,
        test.status === 'published' ? 'published test' : 'saved test draft',
        'test',
        test.id,
        test.title
      );
      write(state);
      return withTestCounts(state, test);
    },

    async setStatus(id, status) {
      await wait(140);
      const state = read();
      const me = requireAdmin();
      const test = state.tests.find((t) => t.id === id);
      if (!test) throw new Error('Test not found.');
      test.status = status;
      test.published_at = status === 'published' ? new Date().toISOString() : null;
      test.updated_at = new Date().toISOString();
      logActivity(state, me, status === 'published' ? 'published test' : 'moved test to draft', 'test', id, test.title);
      write(state);
      return withTestCounts(state, test);
    },

    async remove(id) {
      await wait(150);
      const state = read();
      const me = requireAdmin();
      const test = state.tests.find((t) => t.id === id);
      state.tests = state.tests.filter((t) => t.id !== id);
      state.test_questions = state.test_questions.filter((l) => l.test_id !== id);
      logActivity(state, me, 'deleted test', 'test', id, test?.title || '');
      write(state);
    },

    async available() {
      await wait(90);
      const me = requireUser();
      const state = read();
      const published = state.tests.filter((t) => t.status === 'published');
      return sortByDateDesc(
        published.map((test) => {
          const attempt = state.attempts.find((a) => a.test_id === test.id && a.student_id === me.id);
          return {
            ...withTestCounts(state, test),
            my_attempt: attempt
              ? { id: attempt.id, status: attempt.status, submitted_at: attempt.submitted_at }
              : null,
          };
        }),
        'published_at'
      );
    },
  },

  attempts: {
    async start(testId) {
      await wait(160);
      const me = requireUser();
      const state = read();
      const test = state.tests.find((t) => t.id === testId);
      if (!test) throw new Error('Test not found.');
      if (test.status !== 'published') throw new Error('This test is not published yet.');
      const existing = state.attempts.find((a) => a.test_id === testId && a.student_id === me.id);
      if (existing && existing.status !== 'in_progress') {
        throw new Error('You have already attempted this test.');
      }
      if (existing) return testAttemptPayload(state, existing);
      const attempt = {
        id: uid('att'),
        test_id: testId,
        student_id: me.id,
        started_at: new Date().toISOString(),
        submitted_at: null,
        status: 'in_progress',
        time_taken_seconds: 0,
      };
      state.attempts.unshift(attempt);
      write(state);
      return testAttemptPayload(state, attempt);
    },

    async get(id) {
      await wait(60);
      const state = read();
      const attempt = state.attempts.find((a) => a.id === id);
      if (!attempt) return null;
      return testAttemptPayload(state, attempt);
    },

    async saveAnswer({ attemptId, questionId, patch }) {
      await wait(40);
      const state = read();
      const attempt = state.attempts.find((a) => a.id === attemptId);
      if (!attempt || attempt.status !== 'in_progress') throw new Error('This attempt is no longer open.');
      let answer = state.answers.find((a) => a.attempt_id === attemptId && a.question_id === questionId);
      if (!answer) {
        answer = {
          id: uid('ans'),
          attempt_id: attemptId,
          question_id: questionId,
          selected_option: null,
          numerical_value: null,
          is_marked: false,
          visited: true,
        };
        state.answers.push(answer);
      }
      Object.assign(answer, patch, { visited: true });
      write(state);
      return answer;
    },

    async submit(attemptId) {
      await wait(320);
      const me = requireUser();
      const state = read();
      const attempt = state.attempts.find((a) => a.id === attemptId);
      if (!attempt) throw new Error('Attempt not found.');
      if (attempt.student_id !== me.id) throw new Error('This attempt belongs to another student.');
      const test = state.tests.find((t) => t.id === attempt.test_id);
      const links = state.test_questions.filter((l) => l.test_id === attempt.test_id);
      const answers = state.answers.filter((a) => a.attempt_id === attemptId);
      attempt.status = 'submitted';
      attempt.submitted_at = new Date().toISOString();
      attempt.time_taken_seconds = Math.max(
        1,
        Math.round((new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime()) / 1000)
      );
      const existing = state.results.find((r) => r.attempt_id === attemptId);
      const result = {
        id: existing?.id || uid('res'),
        ...evaluateAttempt({ attempt, test, links, questions: state.questions, answers }),
      };
      state.results = state.results.filter((r) => r.attempt_id !== attemptId);
      state.results.unshift(result);
      logActivity(state, me, 'submitted attempt', 'attempt', attemptId, test?.title || '');
      write(state);
      return result;
    },
  },

  results: {
    async listAll({ testId, studentId, search } = {}) {
      await wait(90);
      const state = read();
      const term = String(search || '').toLowerCase();
      const rows = state.results
        .filter((r) => (testId ? r.test_id === testId : true))
        .filter((r) => (studentId ? r.student_id === studentId : true))
        .map((r) => {
          const student = state.users.find((u) => u.id === r.student_id);
          const test = state.tests.find((t) => t.id === r.test_id);
          return {
            ...r,
            student_name: student?.full_name || 'Deleted student',
            student_email: student?.email || '',
            test_title: test?.title || 'Deleted test',
          };
        })
        .filter((r) => (term ? `${r.student_name} ${r.test_title}`.toLowerCase().includes(term) : true));
      return sortByDateDesc(rows, 'created_at');
    },

    async listMine() {
      await wait(90);
      const me = requireUser();
      const state = read();
      return sortByDateDesc(
        state.results
          .filter((r) => r.student_id === me.id)
          .map((r) => {
            const test = state.tests.find((t) => t.id === r.test_id);
            return { ...r, test_title: test?.title || 'Deleted test', student_name: me.full_name };
          }),
        'created_at'
      );
    },

    async byAttempt(attemptId) {
      await wait(90);
      const state = read();
      const me = requireUser();
      const result = state.results.find((r) => r.attempt_id === attemptId);
      if (!result) return null;
      if (me.role !== 'admin' && result.student_id !== me.id) {
        throw new Error('You can only view your own results.');
      }
      const attempt = state.attempts.find((a) => a.id === attemptId);
      const test = state.tests.find((t) => t.id === result.test_id);
      const links = state.test_questions
        .filter((l) => l.test_id === result.test_id)
        .sort((a, b) => a.position - b.position);
      const student = state.users.find((u) => u.id === result.student_id);
      return {
        result,
        attempt,
        test,
        student: student ? publicProfile(student) : null,
        review: links.map((link) => {
          const question = state.questions.find((q) => q.id === link.question_id);
          const answer = state.answers.find(
            (a) => a.attempt_id === attemptId && a.question_id === link.question_id
          );
          return { link, question, answer: answer || null };
        }),
      };
    },
  },

  profiles: {
    async list({ search } = {}) {
      await wait(80);
      const state = read();
      const term = String(search || '').toLowerCase();
      return state.users
        .filter((u) => u.role === 'student')
        .filter((u) => (term ? `${u.full_name} ${u.email}`.toLowerCase().includes(term) : true))
        .map((u) => {
          const attempts = state.attempts.filter((a) => a.student_id === u.id && a.status !== 'in_progress');
          const results = state.results.filter((r) => r.student_id === u.id);
          const avg = results.length
            ? Math.round((results.reduce((s, r) => s + Number(r.percentage), 0) / results.length) * 10) / 10
            : 0;
          return {
            ...publicProfile(u),
            attempts: attempts.length,
            average_score: avg,
          };
        })
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
    },

    async setRole(id, role) {
      await wait(140);
      requireAdmin();
      const state = read();
      const user = state.users.find((u) => u.id === id);
      if (!user) throw new Error('Student not found.');
      user.role = role;
      write(state);
      return publicProfile(user);
    },

    async remove(id) {
      await wait(140);
      requireAdmin();
      const state = read();
      state.users = state.users.filter((u) => u.id !== id);
      state.attempts = state.attempts.filter((a) => a.student_id !== id);
      state.results = state.results.filter((r) => r.student_id !== id);
      write(state);
    },
  },

  documents: {
    async list() {
      await wait(60);
      return sortByDateDesc(read().documents || [], 'created_at');
    },

    async add(file, meta = {}) {
      await wait(150);
      const me = requireAdmin();
      if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
        throw new Error('Only PDF files can be uploaded here.');
      }
      if (file.size > 25 * 1024 * 1024) throw new Error('PDFs must be 25 MB or smaller.');
      const id = uid('pdf');
      await putFile(id, file);
      const state = read();
      const record = {
        id,
        name: file.name,
        size: file.size,
        page_count: meta.pageCount || null,
        imported_count: 0,
        created_by: me.id,
        created_at: new Date().toISOString(),
      };
      state.documents = [record, ...(state.documents || [])];
      write(state);
      return record;
    },

    async file(id) {
      const blob = await getFile(id);
      if (!blob) throw new Error('That PDF is no longer stored on this device.');
      return blob;
    },

    async remove(id) {
      await wait(120);
      requireAdmin();
      const state = read();
      state.documents = (state.documents || []).filter((doc) => doc.id !== id);
      write(state);
      await deleteFile(id).catch(() => {});
    },

    async markImported(id, count) {
      const state = read();
      const doc = (state.documents || []).find((item) => item.id === id);
      if (doc) {
        doc.imported_count = (doc.imported_count || 0) + count;
        doc.last_extracted_at = new Date().toISOString();
        write(state);
      }
    },
  },

  storage: {
    async upload(file) {
      await wait(220);
      const me = requireAdmin();
      if (!file.type.startsWith('image/')) throw new Error('Only image files are allowed.');
      if (file.size > 1.4 * 1024 * 1024) {
        throw new Error('Demo mode stores images in the browser, so keep them under 1.4 MB. Supabase mode allows 5 MB.');
      }
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Could not read that file.'));
        reader.readAsDataURL(file);
      });
      const record = {
        id: uid('img'),
        name: file.name,
        size: file.size,
        url,
        path: `demo/${file.name}`,
        created_by: me.id,
        created_at: new Date().toISOString(),
      };
      const state = read();
      state.images.unshift(record);
      write(state);
      return record;
    },

    async remove(record) {
      await wait(100);
      requireAdmin();
      const state = read();
      state.images = state.images.filter((i) => i.id !== record.id);
      write(state);
    },

    async list() {
      await wait(60);
      return sortByDateDesc(read().images, 'created_at');
    },
  },

  activity: {
    async list(limit = 8) {
      await wait(50);
      return sortByDateDesc(read().activity, 'created_at').slice(0, limit);
    },
  },
};

function testAttemptPayload(state, attempt) {
  const test = state.tests.find((t) => t.id === attempt.test_id);
  const links = state.test_questions
    .filter((l) => l.test_id === attempt.test_id)
    .sort((a, b) => a.position - b.position);
  const questions = links
    .map((link) => {
      const question = state.questions.find((q) => q.id === link.question_id);
      if (!question) return null;
      const {
        correct_option: _co,
        correct_options: _cos,
        correct_value: _cv,
        tolerance: _tol,
        explanation: _ex,
        ...safe
      } = question;
      return { ...safe, marks: link.marks, negative_marks: link.negative_marks, position: link.position };
    })
    .filter(Boolean);
  return {
    attempt,
    test,
    questions,
    answers: state.answers.filter((a) => a.attempt_id === attempt.id),
  };
}
