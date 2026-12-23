import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import {
  ASSERTION_OPTIONS,
  CHAPTERS,
  DIFFICULTIES,
  MAX_IMAGE_MB,
  OPTION_KEYS,
  QUESTION_TYPES,
  SUBJECTS,
} from '../../lib/constants';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { Button, Field, Tabs } from '../ui';

const emptyOption = (id) => ({ id, text: '' });

function blankForm() {
  return {
    question_text: '',
    question_type: 'mcq',
    subject: 'Physics',
    chapter: CHAPTERS.Physics[0],
    topic: '',
    difficulty: 'medium',
    options: [emptyOption('A'), emptyOption('B'), emptyOption('C'), emptyOption('D')],
    correct_option: 'A',
    correct_options: [],
    correct_value: '',
    tolerance: '',
    explanation: '',
    marks: 4,
    negative_marks: 1,
    image_url: '',
    status: 'draft',
  };
}

function fromQuestion(question) {
  return {
    ...blankForm(),
    ...question,
    options:
      question.question_type === 'assertion_reason'
        ? ASSERTION_OPTIONS.map((o) => ({ ...o }))
        : (question.options || []).map((o) => ({ ...o })),
    correct_options: question.correct_options || [],
    correct_value: question.correct_value ?? '',
    tolerance: question.tolerance ?? '',
    explanation: question.explanation || '',
    topic: question.topic || '',
    image_url: question.image_url || '',
  };
}

export default function QuestionForm({ initial, onSubmit, onCancel }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState(() => (initial ? fromQuestion(initial) : blankForm()));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setForm(initial ? fromQuestion(initial) : blankForm());
    setErrors({});
  }, [initial]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const chapters = CHAPTERS[form.subject] || [];

  const setSubject = (subject) => {
    setForm((prev) => ({
      ...prev,
      subject,
      chapter: CHAPTERS[subject]?.[0] || '',
    }));
  };

  const setType = (type) => {
    setForm((prev) => {
      if (type === 'assertion_reason') {
        return {
          ...prev,
          question_type: type,
          options: ASSERTION_OPTIONS.map((o) => ({ ...o })),
          correct_option: prev.correct_option && ['A', 'B', 'C', 'D'].includes(prev.correct_option) ? prev.correct_option : 'A',
        };
      }
      if (type === 'numerical') {
        return { ...prev, question_type: type, options: [], correct_option: null };
      }
      const options = prev.options.length ? prev.options : [emptyOption('A'), emptyOption('B'), emptyOption('C'), emptyOption('D')];
      const correctOption = options.some((o) => o.id === prev.correct_option) ? prev.correct_option : options[0].id;
      return {
        ...prev,
        question_type: type,
        options,
        correct_option: type === 'multiple_select' ? null : correctOption,
        correct_options:
          type === 'multiple_select'
            ? prev.correct_options?.length
              ? prev.correct_options.filter((id) => options.some((o) => o.id === id))
              : [correctOption]
            : [],
      };
    });
  };

  const updateOption = (id, text) => {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((option) => (option.id === id ? { ...option, text } : option)),
    }));
  };

  const addOption = () => {
    setForm((prev) => {
      if (prev.options.length >= OPTION_KEYS.length) return prev;
      return {
        ...prev,
        options: [...prev.options, emptyOption(OPTION_KEYS[prev.options.length])],
      };
    });
  };

  const removeOption = (id) => {
    setForm((prev) => {
      if (prev.options.length <= 2) return prev;
      const remaining = prev.options
        .filter((option) => option.id !== id)
        .map((option, index) => ({ ...option, id: OPTION_KEYS[index] }));
      return {
        ...prev,
        options: remaining,
        correct_option: remaining.some((o) => o.id === prev.correct_option) ? prev.correct_option : remaining[0].id,
        correct_options: (prev.correct_options || []).filter((id) => remaining.some((o) => o.id === id)),
      };
    });
  };

  const uploadImage = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Only image files can be attached.');
      return;
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      toast.error(`Images must be ${MAX_IMAGE_MB} MB or smaller.`);
      return;
    }
    setUploading(true);
    try {
      const record = await db.storage.upload(file);
      set('image_url', record.url);
      toast.success('Image attached to this question.');
    } catch (error) {
      toast.error(error.message || 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const validate = (status) => {
    const next = {};
    if (form.question_text.trim().length < 10) next.question_text = 'Write at least a full sentence.';
    if (!form.subject) next.subject = 'Choose a subject.';
    if (!form.chapter) next.chapter = 'Choose a chapter.';
    if (!(Number(form.marks) > 0)) next.marks = 'Marks must be greater than zero.';

    if (form.question_type === 'numerical') {
      if (form.correct_value === '' || Number.isNaN(Number(form.correct_value))) {
        next.correct_value = 'Enter the correct numerical answer.';
      }
      if (form.tolerance !== '' && Number(form.tolerance) < 0) next.tolerance = 'Tolerance cannot be negative.';
    } else {
      if (form.options.some((option) => !option.text.trim())) next.options = 'Every option needs text.';
      if (form.question_type === 'multiple_select') {
        if (!(form.correct_options || []).length) {
          next.correct_option = 'Tick at least one correct option.';
        }
      } else if (!form.options.some((option) => option.id === form.correct_option)) {
        next.correct_option = 'Select the correct option.';
      }
    }

    if (status === 'published' && next.options) next.options = 'Fill every option before publishing.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async (status) => {
    if (!validate(status)) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        ...form,
        status,
        marks: Number(form.marks),
        negative_marks: Math.abs(Number(form.negative_marks) || 0),
        correct_value: form.question_type === 'numerical' ? Number(form.correct_value) : null,
        tolerance: form.question_type === 'numerical' ? Number(form.tolerance || 0) : null,
        correct_option:
          form.question_type === 'numerical' || form.question_type === 'multiple_select'
            ? null
            : form.correct_option,
        correct_options: form.question_type === 'multiple_select' ? form.correct_options || [] : [],
        options: form.question_type === 'numerical' ? [] : form.options,
        topic: form.topic.trim() || null,
      });
    } finally {
      setSaving(false);
    }
  };

  const typeTabs = useMemo(
    () => QUESTION_TYPES.map((t) => ({ value: t.value, label: t.label })),
    []
  );

  return (
    <form onSubmit={(event) => event.preventDefault()} className="stack">
      <div className="card">
        <div className="card-head">
          <h3>Question</h3>
          <div className="right">
            <Tabs tabs={typeTabs} value={form.question_type} onChange={setType} />
          </div>
        </div>
        <div className="card-body">
          <Field
            label={form.question_type === 'assertion_reason' ? 'Assertion and Reason' : 'Question text'}
            required
            error={errors.question_text}
            hint={
              form.question_type === 'assertion_reason'
                ? 'Use two lines: “Assertion (A): …” and “Reason (R): …”.'
                : 'Plain text or simple formulas. Markdown is not rendered.'
            }
          >
            <textarea
              className="textarea"
              style={{ minHeight: 130 }}
              value={form.question_text}
              onChange={(e) => set('question_text', e.target.value)}
              placeholder={
                form.question_type === 'numerical'
                  ? 'A convex lens has a power of +4 D. What is its focal length in metres?'
                  : 'Which of the following statements about … is correct?'
              }
            />
          </Field>

          <div className="row wrap" style={{ gap: 12 }}>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => uploadImage(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              icon={ImagePlus}
              onClick={() => fileRef.current?.click()}
              loading={uploading}
            >
              {form.image_url ? 'Replace image' : 'Attach image'}
            </Button>
            <span className="hint">PNG, JPG, WEBP or GIF · up to {MAX_IMAGE_MB} MB</span>
          </div>

          {form.image_url ? (
            <div className="row" style={{ marginTop: 14, alignItems: 'flex-start', gap: 12 }}>
              <img src={form.image_url} alt="Attached" className="q-image" style={{ maxWidth: 260, maxHeight: 160 }} />
              <Button type="button" variant="danger" size="sm" icon={X} onClick={() => set('image_url', '')}>
                Remove
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Classification</h3>
        </div>
        <div className="card-body">
          <div className="form-grid">
            <Field label="Subject" required error={errors.subject}>
              <select className="select" value={form.subject} onChange={(e) => setSubject(e.target.value)}>
                {SUBJECTS.map((subject) => (
                  <option key={subject} value={subject}>
                    {subject}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Chapter" required error={errors.chapter}>
              <select className="select" value={form.chapter} onChange={(e) => set('chapter', e.target.value)}>
                {chapters.map((chapter) => (
                  <option key={chapter} value={chapter}>
                    {chapter}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Topic" hint="Optional — helps filtering later.">
              <input
                className="input"
                value={form.topic}
                onChange={(e) => set('topic', e.target.value)}
                placeholder="e.g. Kinetic energy"
              />
            </Field>
            <Field label="Difficulty" required>
              <select className="select" value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
                {DIFFICULTIES.map((level) => (
                  <option key={level} value={level}>
                    {level[0].toUpperCase() + level.slice(1)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{form.question_type === 'numerical' ? 'Answer' : 'Options and correct answer'}</h3>
          {form.question_type === 'mcq' ? (
            <div className="right">
              <Button type="button" size="sm" variant="ghost" icon={Plus} onClick={addOption} disabled={form.options.length >= 5}>
                Add option
              </Button>
            </div>
          ) : null}
        </div>
        <div className="card-body">
          {form.question_type === 'numerical' ? (
            <div className="form-grid">
              <Field label="Correct answer" required error={errors.correct_value}>
                <input
                  className="input"
                  type="number"
                  step="any"
                  value={form.correct_value}
                  onChange={(e) => set('correct_value', e.target.value)}
                  placeholder="0.25"
                />
              </Field>
              <Field label="Tolerance" error={errors.tolerance} hint="Accepted ± range. Leave 0 for exact.">
                <input
                  className="input"
                  type="number"
                  step="any"
                  min="0"
                  value={form.tolerance}
                  onChange={(e) => set('tolerance', e.target.value)}
                  placeholder="0.01"
                />
              </Field>
            </div>
          ) : form.question_type === 'assertion_reason' ? (
            <>
              <p className="hint" style={{ marginBottom: 12 }}>
                Assertion–reason questions use the standard four interpretations. Pick the correct one.
              </p>
              <div className="answer-list">
                {ASSERTION_OPTIONS.map((option) => (
                  <label
                    key={option.id}
                    className={`answer-row ${form.correct_option === option.id ? 'picked' : ''}`}
                  >
                    <input
                      type="radio"
                      name="ar-correct"
                      checked={form.correct_option === option.id}
                      onChange={() => set('correct_option', option.id)}
                    />
                    <span className="k">{option.id}</span>
                    <span className="grow wrap-anywhere">{option.text}</span>
                  </label>
                ))}
              </div>
              {errors.correct_option ? <span className="field-error">{errors.correct_option}</span> : null}
            </>
          ) : (
            <>
              <div className="option-grid">
                {form.options.map((option) => {
                  const isMulti = form.question_type === 'multiple_select';
                  const selected = isMulti
                    ? (form.correct_options || []).includes(option.id)
                    : form.correct_option === option.id;
                  return (
                    <div key={option.id} className={`option-card ${selected ? 'selected' : ''}`}>
                      <div className="option-key">{option.id}</div>
                      <div className="option-body">
                        <input
                          className="input"
                          value={option.text}
                          onChange={(e) => updateOption(option.id, e.target.value)}
                          placeholder={`Option ${option.id}`}
                        />
                        <label className="checkline" style={{ fontSize: 12 }}>
                          <input
                            type={isMulti ? 'checkbox' : 'radio'}
                            name="mcq-correct"
                            checked={selected}
                            onChange={() => {
                              if (!isMulti) {
                                set('correct_option', option.id);
                                return;
                              }
                              const current = form.correct_options || [];
                              set(
                                'correct_options',
                                current.includes(option.id)
                                  ? current.filter((id) => id !== option.id)
                                  : [...current, option.id].sort()
                              );
                            }}
                          />
                          {isMulti ? 'Correct answer' : 'Correct answer'}
                        </label>
                      </div>
                      {form.options.length > 2 ? (
                        <div className="option-side">
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon btn-sm"
                            onClick={() => removeOption(option.id)}
                            aria-label={`Remove option ${option.id}`}
                            title="Remove option"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {errors.options ? <span className="field-error">{errors.options}</span> : null}
              {errors.correct_option ? <span className="field-error">{errors.correct_option}</span> : null}
              <p className="hint" style={{ marginTop: 12 }}>
                Four options by default; up to five. Multiple-select questions accept one or more
                correct options. Desktop shows two per row, mobile stacks them.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Marking and explanation</h3>
        </div>
        <div className="card-body">
          <div className="form-grid">
            <Field label="Marks for correct answer" required error={errors.marks}>
              <input
                className="input"
                type="number"
                min="0.5"
                step="0.5"
                value={form.marks}
                onChange={(e) => set('marks', e.target.value)}
              />
            </Field>
            <Field label="Negative marks" hint="Deduction for a wrong answer. Use 0 for none.">
              <input
                className="input"
                type="number"
                min="0"
                step="0.5"
                value={form.negative_marks}
                onChange={(e) => set('negative_marks', e.target.value)}
              />
            </Field>
            <Field label="Explanation" className="span-2" hint="Shown to students when they review the paper.">
              <textarea
                className="textarea"
                value={form.explanation}
                onChange={(e) => set('explanation', e.target.value)}
                placeholder="Step-by-step reasoning for the correct answer."
              />
            </Field>
          </div>
        </div>
        <div className="card-foot" style={{ justifyContent: 'flex-end' }}>
          {onCancel ? (
            <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={() => save('draft')} loading={saving} icon={UploadCloud}>
            Save draft
          </Button>
          <Button type="button" variant="primary" onClick={() => save('published')} loading={saving}>
            Publish question
          </Button>
        </div>
      </div>
    </form>
  );
}
