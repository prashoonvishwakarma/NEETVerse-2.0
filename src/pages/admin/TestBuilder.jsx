import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  ClipboardList,
  Eye,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { DEFAULT_DURATION, DEFAULT_MARKS, DEFAULT_NEGATIVE, SUBJECTS } from '../../lib/constants';
import { durationLabel, truncate } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
} from '../../components/ui';
import QuestionPicker from '../../components/tests/QuestionPicker';
import TestPreview from '../../components/tests/TestPreview';

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

const blank = {
  title: '',
  description: '',
  instructions:
    'Each correct answer is awarded full marks. Wrong answers carry negative marking as shown on each question. Manage your time carefully.',
  duration_minutes: DEFAULT_DURATION,
  default_marks: DEFAULT_MARKS,
  default_negative: DEFAULT_NEGATIVE,
  scheduled_at: '',
};

export default function TestBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState(blank);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [existingStatus, setExistingStatus] = useState('draft');

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    db.tests
      .get(id)
      .then((test) => {
        if (!alive) return;
        if (!test) {
          toast.error('That test no longer exists.');
          navigate('/admin/tests', { replace: true });
          return;
        }
        setForm({
          id: test.id,
          title: test.title || '',
          description: test.description || '',
          instructions: test.instructions || '',
          duration_minutes: test.duration_minutes ?? DEFAULT_DURATION,
          default_marks: test.default_marks ?? DEFAULT_MARKS,
          default_negative: test.default_negative ?? DEFAULT_NEGATIVE,
          scheduled_at: toLocalInput(test.scheduled_at),
        });
        setExistingStatus(test.status);
        setQuestions(
          (test.questions || []).map((question) => ({
            ...question,
            marks: question.marks ?? test.default_marks,
            negative_marks: question.negative_marks ?? test.default_negative,
          }))
        );
      })
      .catch((error) => toast.error(error.message || 'Could not load the test.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id, navigate, toast]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const totalMarks = useMemo(
    () => questions.reduce((sum, question) => sum + (Number(question.marks) || 0), 0),
    [questions]
  );

  const subjectSplit = useMemo(() => {
    const map = {};
    questions.forEach((question) => {
      map[question.subject] = (map[question.subject] || 0) + 1;
    });
    return map;
  }, [questions]);

  const addQuestions = (incoming) => {
    setQuestions((prev) => {
      const existing = new Set(prev.map((q) => q.id));
      const additions = incoming
        .filter((question) => !existing.has(question.id))
        .map((question) => ({
          ...question,
          marks: Number(form.default_marks) || DEFAULT_MARKS,
          negative_marks: Number(form.default_negative) || 0,
        }));
      return [...prev, ...additions];
    });
  };

  const updateMark = (questionId, key, value) => {
    setQuestions((prev) =>
      prev.map((question) =>
        question.id === questionId ? { ...question, [key]: Math.max(0, Number(value) || 0) } : question
      )
    );
  };

  const move = (index, direction) => {
    setQuestions((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const validate = () => {
    const next = {};
    if (form.title.trim().length < 5) next.title = 'Give the test a clear title.';
    if (!(Number(form.duration_minutes) > 0)) next.duration_minutes = 'Duration must be at least 1 minute.';
    if (!questions.length) next.questions = 'Add at least one question.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async (status) => {
    if (!validate()) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      await db.tests.save({
        ...form,
        id: form.id,
        duration_minutes: Number(form.duration_minutes),
        default_marks: Number(form.default_marks),
        default_negative: Number(form.default_negative),
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        status,
        links: questions.map((question) => ({
          question_id: question.id,
          marks: Number(question.marks),
          negative_marks: Math.abs(Number(question.negative_marks) || 0),
        })),
      });
      toast.success(status === 'published' ? 'Test published. Students can attempt it now.' : 'Draft saved.');
      navigate('/admin/tests');
    } catch (error) {
      toast.error(error.message || 'Could not save the test.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingBlock label="Loading test…" />;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="row" style={{ gap: 10 }}>
            <Link className="btn btn-ghost btn-icon btn-sm" to="/admin/tests" aria-label="Back to tests">
              <ArrowLeft size={16} />
            </Link>
            <h1 style={{ fontSize: 24 }}>{form.id ? 'Edit test' : 'Build a test'}</h1>
            <Badge tone={existingStatus === 'published' ? 'success' : 'warn'}>{existingStatus}</Badge>
          </div>
          <p className="hint" style={{ marginTop: 6 }}>
            {questions.length} questions · {totalMarks} marks · {durationLabel(form.duration_minutes)}
          </p>
        </div>
        <div className="row wrap">
          <Button variant="outline" icon={Eye} onClick={() => setPreviewOpen(true)}>
            Preview
          </Button>
          <Button variant="outline" icon={Save} onClick={() => save('draft')} loading={saving}>
            Save draft
          </Button>
          <Button variant="primary" icon={Send} onClick={() => save('published')} loading={saving}>
            Publish
          </Button>
        </div>
      </div>

      <div className="split" style={{ gridTemplateColumns: '1.55fr 1fr' }}>
        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Test details</h3>
            </div>
            <div className="card-body">
              <Field label="Test title" required error={errors.title}>
                <input
                  className="input"
                  value={form.title}
                  onChange={(event) => set('title', event.target.value)}
                  placeholder="NEET Mock Test 01 — Full Syllabus"
                />
              </Field>
              <Field label="Short description" hint="Shown to students on the test card.">
                <input
                  className="input"
                  value={form.description}
                  onChange={(event) => set('description', event.target.value)}
                  placeholder="Full-length practice paper covering all four subjects."
                />
              </Field>
              <div className="form-grid">
                <Field label="Duration (minutes)" required error={errors.duration_minutes}>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    value={form.duration_minutes}
                    onChange={(event) => set('duration_minutes', event.target.value)}
                  />
                </Field>
                <Field label="Schedule" hint="Optional — when students should attempt it.">
                  <input
                    className="input"
                    type="datetime-local"
                    value={form.scheduled_at}
                    onChange={(event) => set('scheduled_at', event.target.value)}
                  />
                </Field>
                <Field label="Marks per question" hint="Applied to newly added questions.">
                  <input
                    className="input"
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={form.default_marks}
                    onChange={(event) => set('default_marks', event.target.value)}
                  />
                </Field>
                <Field label="Negative marks" hint="Deduction per wrong answer.">
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.default_negative}
                    onChange={(event) => set('default_negative', event.target.value)}
                  />
                </Field>
                <Field label="Instructions" className="span-2">
                  <textarea
                    className="textarea"
                    value={form.instructions}
                    onChange={(event) => set('instructions', event.target.value)}
                  />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Questions</h3>
              <div className="right">
                <Badge tone="neutral">{questions.length} selected</Badge>
                <Button size="sm" variant="outline" icon={Plus} onClick={() => setPickerOpen(true)}>
                  Add questions
                </Button>
              </div>
            </div>
            {questions.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No questions yet"
                description="Pick questions from the bank by subject, chapter, difficulty or type."
                action={
                  <Button size="sm" variant="primary" icon={Plus} onClick={() => setPickerOpen(true)}>
                    Add questions
                  </Button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: 32 }}>#</th>
                      <th style={{ minWidth: 240 }}>Question</th>
                      <th style={{ width: 72 }}>Marks</th>
                      <th style={{ width: 72 }}>Negative</th>
                      <th className="t-right" style={{ width: 104 }}>
                        Order
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions.map((question, index) => (
                      <tr key={question.id}>
                        <td className="mono muted">{index + 1}</td>
                        <td style={{ minWidth: 240 }}>
                          <div className="cell-main wrap-anywhere" style={{ fontWeight: 500 }}>
                            {truncate(question.question_text, 90)}
                          </div>
                          <div className="cell-sub">
                            {question.subject} · {question.chapter}
                          </div>
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            min="0.5"
                            step="0.5"
                            value={question.marks}
                            onChange={(event) => updateMark(question.id, 'marks', event.target.value)}
                            style={{ padding: '6px 8px', fontSize: 12.5 }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            step="0.5"
                            value={question.negative_marks}
                            onChange={(event) => updateMark(question.id, 'negative_marks', event.target.value)}
                            style={{ padding: '6px 8px', fontSize: 12.5 }}
                          />
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              className="btn btn-ghost btn-icon btn-sm"
                              onClick={() => move(index, -1)}
                              disabled={index === 0}
                              aria-label="Move up"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              className="btn btn-ghost btn-icon btn-sm"
                              onClick={() => move(index, 1)}
                              disabled={index === questions.length - 1}
                              aria-label="Move down"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              className="btn btn-ghost btn-icon btn-sm"
                              onClick={() =>
                                setQuestions((prev) => prev.filter((item) => item.id !== question.id))
                              }
                              aria-label="Remove question"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {errors.questions ? (
              <div className="card-foot">
                <span className="field-error">{errors.questions}</span>
              </div>
            ) : null}
          </Card>
        </div>

        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Paper summary</h3>
            </div>
            <div className="card-body stack">
              <div className="row between">
                <span className="hint">Questions</span>
                <b className="mono">{questions.length}</b>
              </div>
              <div className="row between">
                <span className="hint">Total marks</span>
                <b className="mono">{totalMarks}</b>
              </div>
              <div className="row between">
                <span className="hint">Duration</span>
                <b>{durationLabel(form.duration_minutes)}</b>
              </div>
              <div className="row between">
                <span className="hint">Max negative</span>
                <b className="mono">
                  −
                  {questions.length
                    ? Math.max(...questions.map((q) => Number(q.negative_marks) || 0))
                    : form.default_negative}
                </b>
              </div>
              {form.scheduled_at ? (
                <div className="row between">
                  <span className="hint row" style={{ gap: 6 }}>
                    <CalendarClock size={13} /> Scheduled
                  </span>
                  <b className="small">{new Date(form.scheduled_at).toLocaleString('en-IN')}</b>
                </div>
              ) : null}
              <div className="divider" style={{ margin: '4px 0' }} />
              <div className="stack-sm">
                {SUBJECTS.map((subject) => (
                  <div className="row between" key={subject}>
                    <span className="hint">{subject}</span>
                    <Badge tone="neutral">{subjectSplit[subject] || 0} Qs</Badge>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <Card pad>
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <ClipboardList size={15} />
              <b style={{ fontSize: 13.5 }}>Before you publish</b>
            </div>
            <ul className="hint" style={{ paddingLeft: 18, lineHeight: 1.9, fontSize: 12.5 }}>
              <li>Every question must be published in the bank.</li>
              <li>Check the marking scheme in the table above.</li>
              <li>Preview the paper to confirm ordering.</li>
              <li>Publishing makes it available to every student.</li>
            </ul>
          </Card>
        </div>
      </div>

      <QuestionPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onAdd={addQuestions}
        excludeIds={questions.map((question) => question.id)}
      />

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Test preview" wide>
        <TestPreview
          test={{ ...form, scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null }}
          questions={questions}
        />
      </Modal>
    </div>
  );
}
