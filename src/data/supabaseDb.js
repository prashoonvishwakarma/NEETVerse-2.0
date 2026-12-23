import { supabase, isSupabaseConfigured, IMAGE_BUCKET, PDF_BUCKET } from '../lib/supabase';
import { hashQuestionText } from '../lib/duplicates';

function client() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  return supabase;
}

async function me() {
  const { data, error } = await client().auth.getUser();
  if (error || !data.user) throw new Error('You are not signed in.');
  const { data: profile, error: pError } = await client()
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();
  if (pError) throw pError;
  return profile;
}

async function requireAdmin() {
  const profile = await me();
  if (profile.role !== 'admin') throw new Error('Only administrators can do that.');
  return profile;
}

async function logActivity(actor, action, entity, entityId, detail) {
  try {
    await client().from('activity_log').insert({
      actor_id: actor.id,
      actor_name: actor.full_name,
      action,
      entity,
      entity_id: entityId,
      detail,
    });
  } catch {
    /* activity logging must never block the main action */
  }
}

const QUESTION_COLUMNS = '*';

export const supabaseDb = {
  mode: 'supabase',

  auth: {
    async getSession() {
      const { data } = await client().auth.getSession();
      if (!data.session) return null;
      const { data: profile, error } = await client()
        .from('profiles')
        .select('*')
        .eq('id', data.session.user.id)
        .single();
      if (error) throw error;
      return profile;
    },

    async signIn({ email, password }) {
      const { data, error } = await client().auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      const { data: profile, error: pError } = await client()
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      if (pError) throw pError;
      return profile;
    },

    async signUp({ email, password, full_name }) {
      const { data, error } = await client().auth.signUp({
        email,
        password,
        options: { data: { full_name } },
      });
      if (error) throw new Error(error.message);
      if (!data.session) {
        return { needsEmailConfirmation: true, email };
      }
      const { data: profile, error: pError } = await client()
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      if (pError) throw pError;
      return profile;
    },

    async signOut() {
      await client().auth.signOut();
    },

    async resetPassword(email) {
      const { error } = await client().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(error.message);
    },

    async updatePassword(password) {
      const { error } = await client().auth.updateUser({ password });
      if (error) throw new Error(error.message);
    },

    async updateProfile(patch) {
      const profile = await me();
      const { data, error } = await client()
        .from('profiles')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', profile.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    onChange(callback) {
      const { data } = client().auth.onAuthStateChange(() => callback());
      return () => data.subscription.unsubscribe();
    },
  },

  questions: {
    async list(filters = {}) {
      const page = Math.max(1, Number(filters.page) || 1);
      const pageSize = Number(filters.pageSize) || 8;
      const from = (page - 1) * pageSize;
      let query = client()
        .from('questions')
        .select(QUESTION_COLUMNS, { count: 'exact' })
        .order('updated_at', { ascending: false })
        .range(from, from + pageSize - 1);

      if (filters.subject) query = query.eq('subject', filters.subject);
      if (filters.chapter) query = query.eq('chapter', filters.chapter);
      if (filters.topic) query = query.eq('topic', filters.topic);
      if (filters.difficulty) query = query.eq('difficulty', filters.difficulty);
      if (filters.type) query = query.eq('question_type', filters.type);
      if (filters.status) query = query.eq('status', filters.status);
      if (filters.search) {
        const term = String(filters.search).replace(/[%_]/g, '');
        query = query.or(
          `question_text.ilike.%${term}%,chapter.ilike.%${term}%,topic.ilike.%${term}%`
        );
      }
      const { data, error, count } = await query;
      if (error) throw error;
      return { rows: data || [], total: count || 0, page, pageSize };
    },

    async all(filters = {}) {
      let query = client().from('questions').select('*').order('updated_at', { ascending: false });
      if (filters.subject) query = query.eq('subject', filters.subject);
      if (filters.chapter) query = query.eq('chapter', filters.chapter);
      if (filters.difficulty) query = query.eq('difficulty', filters.difficulty);
      if (filters.type) query = query.eq('question_type', filters.type);
      if (filters.status) query = query.eq('status', filters.status);
      if (filters.search) {
        const term = String(filters.search).replace(/[%_]/g, '');
        query = query.or(
          `question_text.ilike.%${term}%,chapter.ilike.%${term}%,topic.ilike.%${term}%`
        );
      }
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },

    async get(id) {
      const { data, error } = await client().from('questions').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return data;
    },

    async save(payload) {
      const profile = await requireAdmin();
      const now = new Date().toISOString();
      if (payload.id) {
        const { id, ...patch } = payload;
        const { data, error } = await client()
          .from('questions')
          .update({ ...patch, updated_at: now })
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await client()
        .from('questions')
        .insert({
          ...payload,
          correct_options: payload.correct_options || [],
          content_hash: await hashQuestionText(payload.question_text),
          created_by: profile.id,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();
      if (error) throw error;
      await logActivity(
        profile,
        payload.status === 'published' ? 'published question' : 'saved question draft',
        'question',
        data.id,
        data.topic || data.chapter
      );
      return data;
    },

    async remove(ids) {
      const profile = await requireAdmin();
      const { error } = await client().from('questions').delete().in('id', ids);
      if (error) throw error;
      await logActivity(profile, 'deleted questions', 'question', null, `${ids.length} question(s)`);
    },

    async importMany(questions) {
      const profile = await requireAdmin();
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error('Nothing selected to import.');
      }
      const now = new Date().toISOString();
      const existing = new Set(await supabaseDb.questions.hashes());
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
      if (!accepted.length) return { rows: [], skipped };

      const rows = accepted.map((question) => ({
        question_text: question.question_text,
        question_type: question.question_type,
        subject: question.subject,
        chapter: question.chapter,
        topic: question.topic || null,
        difficulty: question.difficulty || 'medium',
        options: question.question_type === 'numerical' ? [] : question.options || [],
        correct_option: question.question_type === 'numerical' || question.question_type === 'multiple_select' ? null : question.correct_option,
        correct_options: question.question_type === 'multiple_select' ? question.correct_options || [] : [],
        correct_value: question.question_type === 'numerical' ? Number(question.correct_value) : null,
        tolerance: question.question_type === 'numerical' ? Number(question.tolerance || 0) : null,
        explanation: question.explanation || null,
        marks: Number(question.marks) || 4,
        negative_marks: Math.abs(Number(question.negative_marks) || 0),
        image_url: question.image_url || null,
        status: question.status === 'published' ? 'published' : 'draft',
        content_hash: question.content_hash || null,
        created_by: profile.id,
        created_at: now,
        updated_at: now,
      }));

      const { data, error } = await client().from('questions').insert(rows).select();
      if (error) {
        // A hash collision with a question added a moment ago: insert one by one.
        if (String(error.code) === '23505') {
          const inserted = [];
          let blocked = skipped;
          for (const row of rows) {
            const { data: single, error: rowError } = await client()
              .from('questions')
              .insert(row)
              .select()
              .single();
            if (rowError) blocked += 1;
            else inserted.push(single);
          }
          await logActivity(profile, 'imported questions from a PDF', 'question', null, `${inserted.length} question(s)`);
          return { rows: inserted, skipped: blocked };
        }
        throw error;
      }
      await logActivity(profile, 'imported questions from a PDF', 'question', null, `${rows.length} question(s)`);
      return { rows: data, skipped };
    },

    async hashes() {
      const { data, error } = await client().from('questions').select('content_hash, question_text');
      if (error) throw error;
      const list = await Promise.all(
        (data || []).map((row) => row.content_hash || hashQuestionText(row.question_text))
      );
      return list.filter(Boolean);
    },

    async counts() {
      const { data, error } = await client().from('questions').select('subject, status');
      if (error) throw error;
      const rows = data || [];
      const bySubject = {};
      rows.forEach((q) => {
        bySubject[q.subject] = (bySubject[q.subject] || 0) + 1;
      });
      return {
        total: rows.length,
        published: rows.filter((q) => q.status === 'published').length,
        drafts: rows.filter((q) => q.status === 'draft').length,
        bySubject,
      };
    },
  },

  tests: {
    async list({ status } = {}) {
      let query = client()
        .from('tests')
        .select('*, test_questions(count), test_attempts(count)')
        .order('created_at', { ascending: false });
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map((row) => ({
        ...row,
        question_count: row.test_questions?.[0]?.count || 0,
        attempt_count: row.test_attempts?.[0]?.count || 0,
      }));
    },

    async get(id) {
      const { data, error } = await client()
        .from('tests')
        .select('*, test_questions(position, marks, negative_marks, questions(*))')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const questions = (data.test_questions || [])
        .sort((a, b) => a.position - b.position)
        .map((link) => ({
          ...link.questions,
          marks: link.marks,
          negative_marks: link.negative_marks,
          position: link.position,
        }))
        .filter(Boolean);
      return {
        ...data,
        question_count: questions.length,
        total_marks: questions.reduce((sum, q) => sum + Number(q.marks || 0), 0),
        questions,
      };
    },

    async save({ questionIds = [], links: markLinks, ...payload }) {
      const profile = await requireAdmin();
      const now = new Date().toISOString();
      let test;
      if (payload.id) {
        const { id, questions, ...patch } = payload;
        const { data, error } = await client()
          .from('tests')
          .update({ ...patch, updated_at: now })
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        test = data;
      } else {
        const { data, error } = await client()
          .from('tests')
          .insert({ ...payload, created_by: profile.id, created_at: now, updated_at: now })
          .select()
          .single();
        if (error) throw error;
        test = data;
      }

      const { error: clearError } = await client()
        .from('test_questions')
        .delete()
        .eq('test_id', test.id);
      if (clearError) throw clearError;

      const rows = markLinks?.length
        ? markLinks
        : questionIds.map((questionId) => ({ question_id: questionId }));
      if (rows.length) {
        const links = rows.map((row, index) => ({
          test_id: test.id,
          question_id: row.question_id,
          position: index + 1,
          marks: Number(row.marks ?? test.default_marks) || 4,
          negative_marks: Number(row.negative_marks ?? test.default_negative) || 0,
        }));
        const { error: linkError } = await client().from('test_questions').insert(links);
        if (linkError) throw linkError;
      }

      await logActivity(
        profile,
        test.status === 'published' ? 'published test' : 'saved test draft',
        'test',
        test.id,
        test.title
      );
      return { ...test, question_count: questionIds.length };
    },

    async setStatus(id, status) {
      const profile = await requireAdmin();
      const { data, error } = await client()
        .from('tests')
        .update({
          status,
          published_at: status === 'published' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      await logActivity(
        profile,
        status === 'published' ? 'published test' : 'moved test to draft',
        'test',
        id,
        data.title
      );
      return data;
    },

    async remove(id) {
      const profile = await requireAdmin();
      const { data } = await client().from('tests').select('title').eq('id', id).maybeSingle();
      const { error } = await client().from('tests').delete().eq('id', id);
      if (error) throw error;
      await logActivity(profile, 'deleted test', 'test', id, data?.title || '');
    },

    async available() {
      const profile = await me();
      const { data, error } = await client()
        .from('tests')
        .select('*, test_questions(count)')
        .eq('status', 'published')
        .order('published_at', { ascending: false });
      if (error) throw error;
      const { data: attempts, error: aError } = await client()
        .from('test_attempts')
        .select('id, test_id, status, submitted_at')
        .eq('student_id', profile.id);
      if (aError) throw aError;
      return (data || []).map((test) => ({
        ...test,
        question_count: test.test_questions?.[0]?.count || 0,
        my_attempt: (attempts || []).find((a) => a.test_id === test.id) || null,
      }));
    },
  },

  attempts: {
    async start(testId) {
      const profile = await me();
      const { data: existing, error: eError } = await client()
        .from('test_attempts')
        .select('*')
        .eq('test_id', testId)
        .eq('student_id', profile.id)
        .maybeSingle();
      if (eError) throw eError;
      if (existing && existing.status !== 'in_progress') {
        throw new Error('You have already attempted this test.');
      }
      let attempt = existing;
      if (!attempt) {
        const { data, error } = await client()
          .from('test_attempts')
          .insert({ test_id: testId, student_id: profile.id, started_at: new Date().toISOString() })
          .select()
          .single();
        if (error) throw error;
        attempt = data;
      }
      return supabaseDb.attempts.get(attempt.id);
    },

    async get(id) {
      const { data: attempt, error } = await client()
        .from('test_attempts')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!attempt) return null;
      const { data: test, error: tError } = await client()
        .from('tests')
        .select('*')
        .eq('id', attempt.test_id)
        .single();
      if (tError) throw tError;
      const { data: links, error: lError } = await client()
        .from('test_questions')
        .select('position, marks, negative_marks, questions(*)')
        .eq('test_id', attempt.test_id)
        .order('position');
      if (lError) throw lError;
      const { data: answers, error: aError } = await client()
        .from('student_answers')
        .select('*')
        .eq('attempt_id', id);
      if (aError) throw aError;
      const questions = (links || []).map((link) => {
        const {
          correct_option: _co,
          correct_options: _cos,
          correct_value: _cv,
          tolerance: _tol,
          explanation: _ex,
          ...safe
        } = link.questions;
        return {
          ...safe,
          marks: link.marks,
          negative_marks: link.negative_marks,
          position: link.position,
        };
      });
      return { attempt, test, questions, answers: answers || [] };
    },

    async saveAnswer({ attemptId, questionId, patch }) {
      const { error } = await client()
        .from('student_answers')
        .upsert(
          {
            attempt_id: attemptId,
            question_id: questionId,
            visited: true,
            ...patch,
          },
          { onConflict: 'attempt_id,question_id' }
        );
      if (error) throw error;
    },

    async submit(attemptId) {
      const { data, error } = await client().rpc('submit_attempt', { p_attempt_id: attemptId });
      if (error) throw error;
      return data;
    },
  },

  results: {
    async listAll({ testId, studentId, search } = {}) {
      let query = client()
        .from('results')
        .select('*, student:profiles(full_name, email), test:tests(title)')
        .order('created_at', { ascending: false });
      if (testId) query = query.eq('test_id', testId);
      if (studentId) query = query.eq('student_id', studentId);
      const { data, error } = await query;
      if (error) throw error;
      const term = String(search || '').toLowerCase();
      return (data || [])
        .map((r) => ({
          ...r,
          student_name: r.student?.full_name || 'Student',
          student_email: r.student?.email || '',
          test_title: r.test?.title || 'Test',
        }))
        .filter((r) =>
          term ? `${r.student_name} ${r.test_title}`.toLowerCase().includes(term) : true
        );
    },

    async listMine() {
      const profile = await me();
      const { data, error } = await client()
        .from('results')
        .select('*, test:tests(title)')
        .eq('student_id', profile.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map((r) => ({
        ...r,
        student_name: profile.full_name,
        test_title: r.test?.title || 'Test',
      }));
    },

    async byAttempt(attemptId) {
      const { data: result, error } = await client()
        .from('results')
        .select('*')
        .eq('attempt_id', attemptId)
        .maybeSingle();
      if (error) throw error;
      if (!result) return null;
      const { data: attempt } = await client()
        .from('test_attempts')
        .select('*')
        .eq('id', attemptId)
        .maybeSingle();
      const { data: test } = await client()
        .from('tests')
        .select('*')
        .eq('id', result.test_id)
        .single();
      const { data: student } = await client()
        .from('profiles')
        .select('id, full_name, email')
        .eq('id', result.student_id)
        .maybeSingle();
      const { data: links } = await client()
        .from('test_questions')
        .select('position, marks, negative_marks, questions(*)')
        .eq('test_id', result.test_id)
        .order('position');
      const { data: answers } = await client()
        .from('student_answers')
        .select('*')
        .eq('attempt_id', attemptId);
      const review = (links || []).map((link) => ({
        link,
        question: link.questions,
        answer:
          (answers || []).find((a) => a.question_id === link.questions?.id) || null,
      }));
      return { result, attempt, test, student, review };
    },
  },

  profiles: {
    async list({ search } = {}) {
      let query = client().from('student_overview').select('*').order('full_name');
      if (search) {
        const term = String(search).replace(/[%_]/g, '');
        query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },

    async setRole(id, role) {
      await requireAdmin();
      const { error } = await client().from('profiles').update({ role }).eq('id', id);
      if (error) throw error;
    },

    async remove(id) {
      await requireAdmin();
      const { error } = await client().from('profiles').delete().eq('id', id);
      if (error) throw error;
    },
  },

  documents: {
    async list() {
      const { data, error } = await client()
        .from('pdf_documents')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },

    async add(file, meta = {}) {
      const profile = await requireAdmin();
      if (!/\.pdf$/i.test(file.name)) throw new Error('Only PDF files can be uploaded here.');
      if (file.size > 25 * 1024 * 1024) throw new Error('PDFs must be 25 MB or smaller.');
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
      const path = `${profile.id}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await client()
        .storage.from(PDF_BUCKET)
        .upload(path, file, { cacheControl: '3600', upsert: false, contentType: 'application/pdf' });
      if (uploadError) throw uploadError;
      const { data, error } = await client()
        .from('pdf_documents')
        .insert({
          name: file.name,
          path,
          size: file.size,
          page_count: meta.pageCount || null,
          uploaded_by: profile.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async file(id) {
      const { data: row, error } = await client()
        .from('pdf_documents')
        .select('path')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!row) throw new Error('That PDF is no longer available.');
      const { data: signed, error: signError } = await client()
        .storage.from(PDF_BUCKET)
        .createSignedUrl(row.path, 3600);
      if (signError) throw signError;
      const response = await fetch(signed.signedUrl);
      if (!response.ok) throw new Error('Could not download that PDF.');
      return response.blob();
    },

    async remove(id) {
      await requireAdmin();
      const { data: row } = await client()
        .from('pdf_documents')
        .select('path')
        .eq('id', id)
        .maybeSingle();
      if (row?.path) {
        await client().storage.from(PDF_BUCKET).remove([row.path]);
      }
      const { error } = await client().from('pdf_documents').delete().eq('id', id);
      if (error) throw error;
    },

    async markImported(id, count) {
      const { data: row } = await client()
        .from('pdf_documents')
        .select('imported_count')
        .eq('id', id)
        .maybeSingle();
      await client()
        .from('pdf_documents')
        .update({
          imported_count: (row?.imported_count || 0) + count,
          last_extracted_at: new Date().toISOString(),
        })
        .eq('id', id);
    },
  },

  storage: {
    async upload(file) {
      const profile = await requireAdmin();
      if (!file.type.startsWith('image/')) throw new Error('Only image files are allowed.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
      const path = `${profile.id}/${Date.now()}-${safeName}`;
      const { error } = await client().storage.from(IMAGE_BUCKET).upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      });
      if (error) throw error;
      const { data: publicUrl } = client().storage.from(IMAGE_BUCKET).getPublicUrl(path);
      const { data, error: dbError } = await client()
        .from('question_images')
        .insert({
          name: file.name,
          path,
          url: publicUrl.publicUrl,
          size: file.size,
          created_by: profile.id,
        })
        .select()
        .single();
      if (dbError) throw dbError;
      return data;
    },

    async remove(record) {
      await requireAdmin();
      if (record.path) {
        await client().storage.from(IMAGE_BUCKET).remove([record.path]);
      }
      const { error } = await client().from('question_images').delete().eq('id', record.id);
      if (error) throw error;
    },

    async list() {
      const { data, error } = await client()
        .from('question_images')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  },

  activity: {
    async list(limit = 8) {
      const { data, error } = await client()
        .from('activity_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data || [];
    },
  },
};
