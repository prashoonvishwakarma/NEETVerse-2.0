import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { db } from '../../data/db';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ASSERTION_OPTIONS, TYPE_LABEL } from '../../lib/constants';
import { clock } from '../../lib/utils';
import { Badge, Button, LoadingBlock } from '../../components/ui';

const PALETTE_LEGEND = [
  { label: 'Answered', color: '#10b981' },
  { label: 'Not answered', color: '#ef4444' },
  { label: 'Not visited', color: 'var(--surface-3)' },
  { label: 'Marked for review', color: '#8b5cf6' },
];

export default function TakeTest() {
  const { attemptId } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [visited, setVisited] = useState([]);
  const [remaining, setRemaining] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const submittedRef = useRef(false);
  const saveErrorRef = useRef(false);

  const resultsPath = profile?.role === 'admin' ? '/admin/results' : '/app/results';

  useEffect(() => {
    let alive = true;
    db.attempts
      .get(attemptId)
      .then((data) => {
        if (!alive) return;
        if (!data) {
          setError('We could not find that attempt.');
          return;
        }
        if (data.attempt.status !== 'in_progress') {
          navigate(`${resultsPath}/${attemptId}`, { replace: true });
          return;
        }
        setPayload(data);
        const map = {};
        (data.answers || []).forEach((answer) => {
          map[answer.question_id] = {
            selected_option: answer.selected_option,
            selected_options: answer.selected_options || [],
            numerical_value: answer.numerical_value,
            is_marked: Boolean(answer.is_marked),
          };
        });
        setAnswers(map);

        const durationMs = Number(data.test.duration_minutes) * 60000;
        const deadline = new Date(data.attempt.started_at).getTime() + durationMs;
        setRemaining(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
      })
      .catch((err) => setError(err.message || 'Could not load this attempt.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [attemptId, navigate, resultsPath]);

  const timerRunning = remaining !== null;

  useEffect(() => {
    if (!timerRunning) return undefined;
    const timer = setInterval(() => {
      setRemaining((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => clearInterval(timer);
  }, [timerRunning]);

  const submit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        await db.attempts.submit(attemptId);
        toast.success(auto ? 'Time is up — your paper was submitted automatically.' : 'Paper submitted.');
        navigate(`${resultsPath}/${attemptId}`, { replace: true });
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        toast.error(err.message || 'Could not submit your paper.');
      }
    },
    [attemptId, navigate, resultsPath, toast]
  );

  useEffect(() => {
    if (remaining === 0 && payload && !submittedRef.current) {
      submit(true);
    }
  }, [remaining, payload, submit]);

  useEffect(() => {
    const handler = (event) => {
      if (submittedRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const questions = payload?.questions || [];
  const question = questions[index];

  useEffect(() => {
    if (!question) return;
    setVisited((prev) => (prev.includes(question.id) ? prev : [...prev, question.id]));
  }, [question]);

  const persist = (questionId, patch) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { ...(prev[questionId] || {}), ...patch },
    }));
    db.attempts.saveAnswer({ attemptId, questionId, patch }).catch((err) => {
      if (saveErrorRef.current) return;
      saveErrorRef.current = true;
      toast.error(err.message || 'Autosave stopped working. Check your connection.');
    });
  };

  const isAnswered = (questionId) => {
    const answer = answers[questionId];
    if (!answer) return false;
    const target = questions.find((q) => q.id === questionId);
    if (!target) return false;
    if (target.question_type === 'numerical') {
      return answer.numerical_value !== null && answer.numerical_value !== undefined && answer.numerical_value !== '';
    }
    if (target.question_type === 'multiple_select') {
      return Array.isArray(answer.selected_options) && answer.selected_options.length > 0;
    }
    return Boolean(answer.selected_option);
  };

  const paletteState = (item) => {
    const answer = answers[item.id];
    const seen = visited.includes(item.id);
    if (answer?.is_marked) return isAnswered(item.id) ? 'marked-answered' : 'marked';
    if (isAnswered(item.id)) return 'answered';
    if (seen) return 'not-answered';
    return 'not-visited';
  };

  const answeredCount = questions.filter((item) => isAnswered(item.id)).length;
  const counts = {
    answered: answeredCount,
    marked: questions.filter((item) => answers[item.id]?.is_marked).length,
    unanswered: questions.length - answeredCount,
    total: questions.length,
  };

  if (loading) return <LoadingBlock label="Preparing your paper…" />;
  if (error || !payload) {
    return (
      <div className="exam">
        <div className="loading-block">
          <p className="hint">{error || 'This attempt is unavailable.'}</p>
          <Button onClick={() => navigate(resultsPath)}>Back</Button>
        </div>
      </div>
    );
  }

  const { test } = payload;
  const options = question?.question_type === 'assertion_reason' ? ASSERTION_OPTIONS : question?.options || [];
  const timerClass = remaining <= 60 ? 'danger' : remaining <= 300 ? 'warn' : '';

  return (
    <div className="exam">
      <header className="exam-top">
        <div className="brand-mark" style={{ width: 34, height: 34, borderRadius: 10, fontSize: 15 }}>
          N
        </div>
        <div>
          <div className="exam-title">{test.title}</div>
          <div className="exam-sub">
            Question {index + 1} of {questions.length} · +{test.default_marks} / −{test.default_negative}
          </div>
        </div>
        <span className="grow" />
        <div className={`timer ${timerClass}`}>
          <Clock size={16} /> {clock(remaining ?? 0)}
        </div>
        <Button variant="primary" icon={Send} onClick={() => setConfirmOpen(true)} loading={submitting}>
          Submit
        </Button>
      </header>

      <div className="exam-body">
        <div className="exam-q">
          {question ? (
            <>
              <div className="exam-q-head">
                <span className="q-number">Question {index + 1}</span>
                <Badge tone="brand">{question.subject}</Badge>
                <Badge tone="neutral">{TYPE_LABEL[question.question_type]}</Badge>
                <Badge tone="neutral">
                  +{question.marks} / −{Math.abs(question.negative_marks || 0)}
                </Badge>
                {answers[question.id]?.is_marked ? (
                  <Badge tone="warn">
                    <Flag size={11} /> Marked
                  </Badge>
                ) : null}
              </div>

              <div className="q-text">{question.question_text}</div>

              {question.image_url ? (
                <img src={question.image_url} alt="Question figure" className="q-image" />
              ) : null}

              {question.question_type === 'numerical' ? (
                <div style={{ marginTop: 22, maxWidth: 280 }}>
                  <label className="label" style={{ marginBottom: 8 }}>
                    Your answer
                  </label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    placeholder="Enter a number"
                    value={answers[question.id]?.numerical_value ?? ''}
                    onChange={(event) =>
                      persist(question.id, {
                        numerical_value:
                          event.target.value === '' ? null : Number(event.target.value),
                        selected_option: null,
                      })
                    }
                  />
                  <p className="hint" style={{ marginTop: 8 }}>
                    Up to {question.tolerance ? `±${question.tolerance}` : 'exact'} tolerance is accepted.
                  </p>
                </div>
              ) : (
                <div className="exam-options">
                  {question.question_type === 'multiple_select' ? (
                    <p className="hint" style={{ marginBottom: 6 }}>
                      One or more options may be correct.
                    </p>
                  ) : null}
                  {options.map((option) => {
                    const isMulti = question.question_type === 'multiple_select';
                    const current = answers[question.id] || {};
                    const picked = isMulti
                      ? (current.selected_options || []).includes(option.id)
                      : current.selected_option === option.id;
                    return (
                      <label key={option.id} className={`answer-row ${picked ? 'picked' : ''}`}>
                        <input
                          type={isMulti ? 'checkbox' : 'radio'}
                          name={`question-${question.id}`}
                          checked={picked}
                          onChange={() => {
                            if (!isMulti) {
                              persist(question.id, {
                                selected_option: option.id,
                                selected_options: [],
                                numerical_value: null,
                              });
                              return;
                            }
                            const list = current.selected_options || [];
                            persist(question.id, {
                              selected_options: picked
                                ? list.filter((id) => id !== option.id)
                                : [...list, option.id].sort(),
                              selected_option: null,
                              numerical_value: null,
                            });
                          }}
                        />
                        <span className="k">{option.id}</span>
                        <span className="grow wrap-anywhere">{option.text}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <p className="hint">No questions in this paper.</p>
          )}
        </div>

        <aside className="palette">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h4 style={{ margin: 0 }}>Question palette</h4>
            <Badge tone="neutral">{counts.answered}/{counts.total}</Badge>
          </div>
          <div className="palette-grid">
            {questions.map((item, itemIndex) => {
              const state = paletteState(item);
              return (
                <button
                  key={item.id}
                  className={`pal-btn ${state} ${itemIndex === index ? 'current' : ''}`}
                  onClick={() => setIndex(itemIndex)}
                  title={`Question ${itemIndex + 1}`}
                >
                  {itemIndex + 1}
                </button>
              );
            })}
          </div>
          <div className="legend">
            {PALETTE_LEGEND.map((item) => (
              <span key={item.label}>
                <i style={{ background: item.color }} /> {item.label}
              </span>
            ))}
          </div>
          <div className="divider" />
          <div className="stack-sm">
            <div className="row between small">
              <span className="muted">Answered</span>
              <b>{counts.answered}</b>
            </div>
            <div className="row between small">
              <span className="muted">Not answered</span>
              <b>{counts.unanswered}</b>
            </div>
            <div className="row between small">
              <span className="muted">Marked</span>
              <b>{counts.marked}</b>
            </div>
          </div>
        </aside>
      </div>

      <footer className="exam-foot">
        <Button
          variant="outline"
          icon={ArrowLeft}
          onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
          disabled={index === 0}
        >
          Previous
        </Button>
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={() =>
            question &&
            persist(question.id, { selected_option: null, selected_options: [], numerical_value: null })
          }
          disabled={!question}
        >
          Clear response
        </Button>
        <Button
          variant="outline"
          icon={Flag}
          onClick={() => question && persist(question.id, { is_marked: !answers[question.id]?.is_marked })}
          disabled={!question}
        >
          {answers[question?.id]?.is_marked ? 'Unmark review' : 'Mark for review'}
        </Button>
        <span className="right" />
        {index === questions.length - 1 ? (
          <Button variant="primary" icon={Send} onClick={() => setConfirmOpen(true)}>
            Review & submit
          </Button>
        ) : (
          <Button variant="primary" onClick={() => setIndex((prev) => Math.min(questions.length - 1, prev + 1))}>
            Save & next <ArrowRight size={15} />
          </Button>
        )}
      </footer>

      {confirmOpen ? (
        <div className="overlay" role="presentation">
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <h3>Submit your paper?</h3>
              <button className="modal-x" onClick={() => setConfirmOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                <div className="empty-icon" style={{ width: 42, height: 42, borderRadius: 12, marginBottom: 0 }}>
                  <AlertTriangle size={20} />
                </div>
                <div className="grow">
                  <p className="hint" style={{ fontSize: 13.5, lineHeight: 1.7 }}>
                    Once submitted, this attempt is final and cannot be reopened. The timer is at{' '}
                    <b>{clock(remaining ?? 0)}</b>.
                  </p>
                  <div className="stack-sm" style={{ marginTop: 14 }}>
                    <div className="row between small">
                      <span className="muted">Answered</span>
                      <Badge tone="success">{counts.answered}</Badge>
                    </div>
                    <div className="row between small">
                      <span className="muted">Not answered</span>
                      <Badge tone="danger">{counts.unanswered}</Badge>
                    </div>
                    <div className="row between small">
                      <span className="muted">Marked for review</span>
                      <Badge tone="warn">{counts.marked}</Badge>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
                Keep writing
              </Button>
              <Button variant="primary" icon={CheckCircle2} onClick={() => submit(false)} loading={submitting}>
                Submit paper
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
