import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flag,
  ListChecks,
  PlayCircle,
  Target,
} from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { durationLabel, formatDate } from '../../lib/utils';
import { Badge, Button, Card, EmptyState, LoadingBlock } from '../../components/ui';

const RULES = [
  { icon: Clock, text: 'The timer starts as soon as you begin and cannot be paused.' },
  { icon: ListChecks, text: 'Use the question palette to jump between questions at any time.' },
  { icon: Flag, text: 'Mark questions for review if you want to revisit them before submitting.' },
  { icon: Target, text: 'Wrong answers may carry negative marks — check the marking scheme below.' },
  { icon: CheckCircle2, text: 'Answers are saved automatically. The paper submits itself when time runs out.' },
];

export default function TestInstructions() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [test, setTest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    db.tests
      .available()
      .then((rows) => {
        if (!alive) return;
        const found = rows.find((row) => row.id === testId);
        setTest(found || null);
      })
      .catch((error) => toast.error(error.message || 'Could not load the test.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [testId, toast]);

  const start = async () => {
    setStarting(true);
    try {
      const payload = await db.attempts.start(testId);
      navigate(`/exam/${payload.attempt.id}`, { replace: true });
    } catch (error) {
      toast.error(error.message || 'Could not start the test.');
    } finally {
      setStarting(false);
    }
  };

  if (loading) return <LoadingBlock label="Loading test instructions…" />;

  if (!test) {
    return (
      <EmptyState
        icon={BookOpen}
        title="This test is not available"
        description="It may be unpublished, scheduled for later, or already attempted."
        action={<Link className="btn btn-primary" to="/app/tests">Back to tests</Link>}
      />
    );
  }

  const locked = test.scheduled_at && new Date(test.scheduled_at) > new Date();
  const alreadyDone = test.my_attempt && test.my_attempt.status !== 'in_progress';

  return (
    <div className="stack" style={{ maxWidth: 880, margin: '0 auto' }}>
      <div className="row" style={{ gap: 10 }}>
        <Link className="btn btn-ghost btn-icon btn-sm" to="/app/tests" aria-label="Back to tests">
          <ArrowLeft size={16} />
        </Link>
        <h1 style={{ fontSize: 24 }}>{test.title}</h1>
      </div>

      <Card>
        <div className="card-body stack">
          <div className="row wrap" style={{ gap: 16, fontSize: 13, color: 'var(--muted)' }}>
            <span className="row" style={{ gap: 6 }}>
              <ListChecks size={15} /> {test.question_count} questions
            </span>
            <span className="row" style={{ gap: 6 }}>
              <Clock size={15} /> {durationLabel(test.duration_minutes)}
            </span>
            <span className="row" style={{ gap: 6 }}>
              <Target size={15} /> {test.total_marks ?? test.question_count * test.default_marks} marks
            </span>
            <span className="row" style={{ gap: 6 }}>
              <Target size={15} /> +{test.default_marks} / −{test.default_negative}
            </span>
            {test.scheduled_at ? (
              <span className="row" style={{ gap: 6 }}>
                <CalendarClock size={15} /> {formatDate(test.scheduled_at, true)}
              </span>
            ) : null}
          </div>

          <div className="divider" />

          <div>
            <h3 style={{ fontSize: 15, marginBottom: 10 }}>Instructions</h3>
            <p className="hint" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: 'var(--text-2)' }}>
              {test.instructions || 'Read every question carefully and submit before the timer ends.'}
            </p>
          </div>

          <div className="stack-sm">
            {RULES.map((rule) => (
              <div className="row" key={rule.text} style={{ alignItems: 'flex-start', gap: 10 }}>
                <rule.icon size={15} style={{ marginTop: 3, color: 'var(--primary)', flex: '0 0 auto' }} />
                <span className="hint" style={{ fontSize: 13 }}>
                  {rule.text}
                </span>
              </div>
            ))}
          </div>

          <div
            className="row"
            style={{ alignItems: 'flex-start', gap: 10, padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)' }}
          >
            <AlertTriangle size={16} style={{ color: 'var(--medium)', marginTop: 2, flex: '0 0 auto' }} />
            <span className="hint" style={{ fontSize: 12.5 }}>
              You get one attempt for this paper. Once submitted, the result is final and cannot be
              reopened.
            </span>
          </div>

          <label className="checkline">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
            I have read the instructions and I am ready to begin.
          </label>

          <div className="row wrap" style={{ gap: 10 }}>
            {alreadyDone ? (
              <Link className="btn btn-outline" to={`/app/results/${test.my_attempt.id}`}>
                <CheckCircle2 size={15} /> View your result
              </Link>
            ) : null}
            {test.my_attempt && test.my_attempt.status === 'in_progress' ? (
              <Link className="btn btn-primary" to={`/exam/${test.my_attempt.id}`}>
                <PlayCircle size={15} /> Resume attempt
              </Link>
            ) : (
              <Button
                variant="primary"
                icon={PlayCircle}
                disabled={!agreed || locked || alreadyDone}
                loading={starting}
                onClick={start}
              >
                Start test
              </Button>
            )}
            {locked ? <Badge tone="warn">Opens {formatDate(test.scheduled_at, true)}</Badge> : null}
          </div>
        </div>
      </Card>
    </div>
  );
}
