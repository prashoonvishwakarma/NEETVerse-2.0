import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  ListChecks,
  PlayCircle,
  RefreshCw,
  Target,
} from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { durationLabel, formatDate } from '../../lib/utils';
import { Badge, Button, Card, EmptyState, LoadingBlock } from '../../components/ui';

export default function AvailableTests() {
  const toast = useToast();
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    db.tests
      .available()
      .then((rows) => {
        if (alive) setTests(rows);
      })
      .catch((error) => toast.error(error.message || 'Could not load tests.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey, toast]);

  if (loading) return <LoadingBlock label="Loading tests…" />;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Available tests</h1>
          <p className="hint">Published papers your teacher has made available. Read the instructions before you start.</p>
        </div>
        <Button variant="outline" icon={RefreshCw} onClick={() => setReloadKey((k) => k + 1)}>
          Refresh
        </Button>
      </div>

      {tests.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="No tests published yet"
            description="When your teacher publishes a paper it will appear here, ready to attempt."
          />
        </Card>
      ) : (
        <div className="grid-2">
          {tests.map((test) => {
            const attempt = test.my_attempt;
            const locked = test.scheduled_at && new Date(test.scheduled_at) > new Date();
            const completed = attempt && attempt.status !== 'in_progress';

            return (
              <Card key={test.id} className="hover test-card">
                <div className="card-body">
                  <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.4 }}>{test.title}</div>
                      <p className="hint" style={{ marginTop: 6 }}>
                        {test.description || 'Practice paper on NEET pattern.'}
                      </p>
                    </div>
                    {completed ? (
                      <Badge tone="success">
                        <CheckCircle2 size={12} /> Done
                      </Badge>
                    ) : attempt ? (
                      <Badge tone="warn">In progress</Badge>
                    ) : locked ? (
                      <Badge tone="warn">Scheduled</Badge>
                    ) : (
                      <Badge tone="info">New</Badge>
                    )}
                  </div>

                  <div className="test-meta">
                    <span>
                      <ListChecks /> {test.question_count} questions
                    </span>
                    <span>
                      <Clock /> {durationLabel(test.duration_minutes)}
                    </span>
                    <span>
                      <Target /> {test.total_marks ?? test.question_count * test.default_marks} marks
                    </span>
                    {test.scheduled_at ? (
                      <span>
                        <CalendarClock /> {formatDate(test.scheduled_at, true)}
                      </span>
                    ) : null}
                  </div>

                  <div className="row wrap" style={{ gap: 8, marginTop: 'auto' }}>
                    {completed ? (
                      <Link className="btn btn-outline btn-block" to={`/app/results/${attempt.id}`}>
                        <FileText size={15} /> View result
                      </Link>
                    ) : attempt ? (
                      <Link className="btn btn-primary btn-block" to={`/exam/${attempt.id}`}>
                        <PlayCircle size={15} /> Resume test
                      </Link>
                    ) : locked ? (
                      <Button className="btn-block" disabled>
                        <Clock size={15} /> Opens {formatDate(test.scheduled_at)}
                      </Button>
                    ) : (
                      <Link className="btn btn-primary btn-block" to={`/app/tests/${test.id}`}>
                        <PlayCircle size={15} /> Start test <ArrowRight size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
