import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CircleSlash, Clock, Target, XCircle } from 'lucide-react';
import { db } from '../../data/db';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ASSERTION_OPTIONS, SUBJECT_META } from '../../lib/constants';
import { durationLabel, formatDate, timeTakenLabel } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DifficultyBadge,
  EmptyState,
  LoadingBlock,
  ProgressBar,
  StatCard,
} from '../../components/ui';
import { Donut } from '../../components/charts';

function OptionRow({ option, isCorrect, isPicked }) {
  return (
    <div className={`opt ${isCorrect ? 'correct' : isPicked ? 'wrong' : ''}`}>
      <b style={{ width: 16, flex: '0 0 auto' }}>{option.id}</b>
      <span className="grow wrap-anywhere">{option.text}</span>
      {isCorrect ? <CheckCircle2 size={15} /> : null}
      {isPicked && !isCorrect ? <XCircle size={15} /> : null}
    </div>
  );
}

export default function ResultDetail() {
  const { attemptId } = useParams();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    db.results
      .byAttempt(attemptId)
      .then((payload) => {
        if (!alive) return;
        if (!payload) {
          setError('We could not find that result.');
          return;
        }
        setData(payload);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err.message || 'Could not load this result.');
        toast.error(err.message || 'Could not load this result.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [attemptId, toast]);

  if (loading) return <LoadingBlock label="Loading your result…" />;

  if (error || !data) {
    return (
      <EmptyState
        icon={CircleSlash}
        title="Result unavailable"
        description={error || 'This attempt may belong to another student.'}
        action={
          <Button onClick={() => navigate(isAdmin ? '/admin/results' : '/app/results')}>Back to results</Button>
        }
      />
    );
  }

  const { result, test, review, student } = data;
  const backTo = isAdmin ? '/admin/results' : '/app/results';

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="row" style={{ gap: 10 }}>
            <Link className="btn btn-ghost btn-icon btn-sm" to={backTo} aria-label="Back to results">
              <ArrowLeft size={16} />
            </Link>
            <h1 style={{ fontSize: 24 }}>{test?.title || 'Test result'}</h1>
          </div>
          <p className="hint" style={{ marginTop: 6 }}>
            Submitted {formatDate(result.created_at, true)} · {durationLabel(test?.duration_minutes || 0)} paper
          </p>
        </div>
        {isAdmin && student ? (
          <div className="row" style={{ gap: 10 }}>
            <Avatar name={student.full_name} size={34} />
            <div>
              <div className="small strong">{student.full_name}</div>
              <div className="hint" style={{ fontSize: 12 }}>
                {student.email}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="stat-grid">
        <StatCard
          icon={Target}
          label="Score"
          value={`${result.score} / ${result.max_score}`}
          foot={<span>{result.percentage}% of the paper</span>}
        />
        <StatCard
          icon={CheckCircle2}
          label="Correct"
          value={result.correct_count}
          foot={<span>{result.accuracy}% accuracy</span>}
          tone="#10b981"
        />
        <StatCard
          icon={XCircle}
          label="Incorrect"
          value={result.incorrect_count}
          foot={<span>{result.unattempted_count} unattempted</span>}
          tone="#ef4444"
        />
        <StatCard
          icon={Clock}
          label="Time taken"
          value={timeTakenLabel(result.time_taken_seconds)}
          foot={<span>of {durationLabel(test?.duration_minutes || 0)}</span>}
          tone="#60a5fa"
        />
      </div>

      <div className="split">
        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Subject-wise performance</h3>
            </div>
            <div className="card-body stack">
              {(result.subject_breakdown || []).length ? (
                (result.subject_breakdown || []).map((subject) => (
                  <div key={subject.subject} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div className="row between">
                      <span className="small strong">{subject.subject}</span>
                      <span className="hint mono">
                        {subject.score} / {subject.max} · {subject.percentage}%
                      </span>
                    </div>
                    <ProgressBar
                      value={subject.percentage}
                      tone={SUBJECT_META[subject.subject]?.color || 'var(--primary)'}
                    />
                    <div className="row" style={{ gap: 6, fontSize: 11.5 }}>
                      <Badge tone="success">{subject.correct} ✓</Badge>
                      <Badge tone="danger">{subject.incorrect} ✕</Badge>
                      <Badge tone="neutral">{subject.unattempted} skipped</Badge>
                    </div>
                  </div>
                ))
              ) : (
                <p className="hint">No subject data recorded for this attempt.</p>
              )}
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Question-wise review</h3>
              <div className="right">
                <Badge tone="neutral">{review.length} questions</Badge>
              </div>
            </div>
            <div className="card-body">
              {review.map((item, index) => {
                const question = item.question;
                if (!question) return null;
                const answer = item.answer;
                const isNumerical = question.question_type === 'numerical';
                const options =
                  question.question_type === 'assertion_reason' ? ASSERTION_OPTIONS : question.options || [];
                const isMulti = question.question_type === 'multiple_select';
                const answered = isNumerical
                  ? answer?.numerical_value !== null && answer?.numerical_value !== undefined
                  : isMulti
                  ? Array.isArray(answer?.selected_options) && answer.selected_options.length > 0
                  : Boolean(answer?.selected_option);
                const isCorrect = isNumerical
                  ? answered && Math.abs(Number(answer.numerical_value) - Number(question.correct_value)) <= Number(question.tolerance || 0)
                  : isMulti
                  ? answered &&
                    [...answer.selected_options].sort().join(',') ===
                      [...(question.correct_options || [])].sort().join(',')
                  : answered && String(answer.selected_option) === String(question.correct_option);

                return (
                  <div className="review-item" key={question.id} style={{ marginBottom: 12 }}>
                    <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
                      <span className="q-number">Q{index + 1}</span>
                      <Badge tone="brand">{question.subject}</Badge>
                      <DifficultyBadge level={question.difficulty} />
                      <span className="grow" />
                      {!answered ? (
                        <Badge tone="neutral">Not attempted</Badge>
                      ) : isCorrect ? (
                        <Badge tone="success">
                          <CheckCircle2 size={12} /> Correct
                        </Badge>
                      ) : (
                        <Badge tone="danger">
                          <XCircle size={12} /> Incorrect
                        </Badge>
                      )}
                    </div>

                    <div className="q-text" style={{ fontSize: 14 }}>
                      {question.question_text}
                    </div>

                    {question.image_url ? (
                      <img src={question.image_url} alt="Question" className="q-image" style={{ maxHeight: 200 }} />
                    ) : null}

                    {isNumerical ? (
                      <div className="row wrap" style={{ gap: 10, marginTop: 14 }}>
                        <Badge tone="success">Correct: {question.correct_value}</Badge>
                        <Badge tone={isCorrect ? 'success' : answered ? 'danger' : 'neutral'}>
                          {answered ? `Your answer: ${answer.numerical_value}` : 'Your answer: none'}
                        </Badge>
                        {Number(question.tolerance) > 0 ? (
                          <Badge tone="neutral">±{question.tolerance}</Badge>
                        ) : null}
                      </div>
                    ) : (
                      <div className="stack-sm" style={{ marginTop: 12 }}>
                        {options.map((option) => (
                          <OptionRow
                            key={option.id}
                            option={option}
                            isCorrect={
                              isMulti
                                ? (question.correct_options || []).includes(option.id)
                                : option.id === question.correct_option
                            }
                            isPicked={
                              isMulti
                                ? (answer?.selected_options || []).includes(option.id)
                                : answer?.selected_option === option.id
                            }
                          />
                        ))}
                      </div>
                    )}

                    {question.explanation ? (
                      <p className="hint" style={{ marginTop: 12, lineHeight: 1.75 }}>
                        <b style={{ color: 'var(--text)' }}>Explanation: </b>
                        {question.explanation}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Attempt summary</h3>
            </div>
            <div className="card-body" style={{ display: 'grid', placeItems: 'center', gap: 16 }}>
              <Donut
                segments={[
                  { label: 'Correct', value: result.correct_count, color: '#10b981' },
                  { label: 'Incorrect', value: result.incorrect_count, color: '#ef4444' },
                  { label: 'Unattempted', value: result.unattempted_count, color: 'var(--surface-3)' },
                ]}
                centerValue={`${result.percentage}%`}
                centerLabel="score"
                size={160}
              />
              <div className="stack-sm" style={{ width: '100%' }}>
                <div className="row between small">
                  <span className="muted">Correct</span>
                  <b>{result.correct_count}</b>
                </div>
                <div className="row between small">
                  <span className="muted">Incorrect</span>
                  <b>{result.incorrect_count}</b>
                </div>
                <div className="row between small">
                  <span className="muted">Unattempted</span>
                  <b>{result.unattempted_count}</b>
                </div>
                <div className="row between small">
                  <span className="muted">Accuracy</span>
                  <b>{result.accuracy}%</b>
                </div>
              </div>
            </div>
          </Card>

          <Card pad>
            <b style={{ fontSize: 13.5 }}>What to do next</b>
            <p className="hint" style={{ marginTop: 8, lineHeight: 1.75 }}>
              {result.percentage >= 60
                ? 'Strong attempt. Review the questions you missed and keep the same pacing in the next paper.'
                : 'Focus on the subjects with the lowest bars first, then retake a similar paper to confirm the gain.'}
            </p>
            <Button
              className="btn-block"
              variant="outline"
              style={{ marginTop: 12 }}
              onClick={() => navigate(isAdmin ? '/admin/tests' : '/app/tests')}
            >
              {isAdmin ? 'Back to tests' : 'Take another test'}
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
