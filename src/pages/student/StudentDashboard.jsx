import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  ListChecks,
  PlayCircle,
  Target,
  TrendingUp,
} from 'lucide-react';
import { db } from '../../data/db';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { SUBJECTS, SUBJECT_META } from '../../lib/constants';
import { durationLabel, formatDate, relativeTime, timeTakenLabel } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  ProgressBar,
  StatCard,
} from '../../components/ui';
import { LineChart } from '../../components/charts';

export default function StudentDashboard() {
  const { profile } = useAuth();
  const toast = useToast();
  const [tests, setTests] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [available, mine] = await Promise.all([db.tests.available(), db.results.listMine()]);
      setTests(available);
      setResults(mine);
    } catch (error) {
      toast.error(error.message || 'Could not load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const completed = results.length;
    const avg = completed
      ? Math.round((results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) / completed) * 10) / 10
      : 0;
    const best = completed ? Math.max(...results.map((r) => Number(r.percentage || 0))) : 0;
    const open = tests.filter((test) => !test.my_attempt && !(test.scheduled_at && new Date(test.scheduled_at) > new Date())).length;

    const subjectTotals = {};
    results.forEach((result) => {
      (result.subject_breakdown || []).forEach((subject) => {
        const bucket = subjectTotals[subject.subject] || { sum: 0, count: 0 };
        bucket.sum += Number(subject.percentage || 0);
        bucket.count += 1;
        subjectTotals[subject.subject] = bucket;
      });
    });
    const subjectProgress = SUBJECTS.map((subject) => ({
      subject,
      value: subjectTotals[subject] ? Math.round((subjectTotals[subject].sum / subjectTotals[subject].count) * 10) / 10 : 0,
    }));

    return { completed, avg, best, open, subjectProgress };
  }, [results, tests]);

  const trend = useMemo(
    () =>
      [...results]
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .slice(-6)
        .map((result) => ({
          label: new Date(result.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
          value: Number(result.percentage || 0),
        })),
    [results]
  );

  if (loading) return <LoadingBlock label="Loading your dashboard…" />;

  const firstName = String(profile?.full_name || 'there').split(' ')[0];
  const upcoming = tests.filter((test) => !test.my_attempt).slice(0, 3);

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Hello, {firstName}</h1>
          <p className="hint">
            {stats.open
              ? `${stats.open} test${stats.open === 1 ? '' : 's'} waiting for you. Keep the momentum going.`
              : 'You have attempted every published test. New papers appear here as soon as they go live.'}
          </p>
        </div>
        <Link className="btn btn-primary" to="/app/tests">
          Browse tests <ArrowRight size={16} />
        </Link>
      </div>

      <div className="stat-grid">
        <StatCard
          icon={BookOpen}
          label="Available tests"
          value={stats.open}
          foot={<span>{tests.length} published in total</span>}
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed"
          value={stats.completed}
          foot={<span>{stats.completed ? 'Every attempt is stored' : 'Attempt your first paper'}</span>}
          tone="#34d399"
        />
        <StatCard
          icon={Target}
          label="Average score"
          value={`${stats.avg}%`}
          foot={<span>Across all attempts</span>}
          tone="#a78bfa"
        />
        <StatCard
          icon={Award}
          label="Best score"
          value={`${stats.best}%`}
          foot={<span>Personal best so far</span>}
          tone="#f59e0b"
        />
      </div>

      <div className="split">
        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Available tests</h3>
              <div className="right">
                <Link className="btn btn-ghost btn-sm" to="/app/tests">
                  View all <ArrowRight size={14} />
                </Link>
              </div>
            </div>
            <div className="card-body">
              {upcoming.length === 0 ? (
                <EmptyState
                  icon={ListChecks}
                  title="Nothing pending"
                  description="You have attempted every published paper. Check back after your teacher publishes a new test."
                />
              ) : (
                <div className="stack-sm">
                  {upcoming.map((test) => {
                    const locked = test.scheduled_at && new Date(test.scheduled_at) > new Date();
                    return (
                      <div
                        key={test.id}
                        className="card pad"
                        style={{ background: 'var(--surface-2)', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}
                      >
                        <div className="grow" style={{ minWidth: 220 }}>
                          <div style={{ fontWeight: 600 }}>{test.title}</div>
                          <div className="row wrap" style={{ gap: 14, marginTop: 6, fontSize: 12, color: 'var(--muted)' }}>
                            <span className="row" style={{ gap: 4 }}>
                              <ListChecks size={13} /> {test.question_count} questions
                            </span>
                            <span className="row" style={{ gap: 4 }}>
                              <Clock size={13} /> {durationLabel(test.duration_minutes)}
                            </span>
                            {test.scheduled_at ? (
                              <span className="row" style={{ gap: 4 }}>
                                <CalendarClock size={13} /> {formatDate(test.scheduled_at, true)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {locked ? (
                          <Badge tone="warn">Opens {formatDate(test.scheduled_at)}</Badge>
                        ) : (
                          <Link className="btn btn-primary btn-sm" to={`/app/tests/${test.id}`}>
                            <PlayCircle size={14} /> Start
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Performance overview</h3>
              <div className="right">
                <Badge tone="neutral">
                  <TrendingUp size={12} /> Last {trend.length || 0} attempts
                </Badge>
              </div>
            </div>
            <div className="card-body">
              {results.length ? (
                <LineChart points={trend} suffix="%" height={170} />
              ) : (
                <EmptyState
                  icon={TrendingUp}
                  title="No performance data yet"
                  description="Your score trend appears here after your first submission."
                />
              )}
            </div>
          </Card>
        </div>

        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Subject-wise progress</h3>
            </div>
            <div className="card-body stack-sm">
              {stats.subjectProgress.map((item) => (
                <div key={item.subject}>
                  <div className="row between" style={{ marginBottom: 5 }}>
                    <span className="small" style={{ fontWeight: 500 }}>
                      {item.subject}
                    </span>
                    <span className="hint mono">{item.value}%</span>
                  </div>
                  <ProgressBar value={item.value} tone={SUBJECT_META[item.subject].color} />
                </div>
              ))}
              {!results.length ? (
                <p className="hint" style={{ marginTop: 6 }}>
                  Attempt a test to see subject-wise accuracy build up here.
                </p>
              ) : null}
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Recent results</h3>
              <div className="right">
                <Link className="btn btn-ghost btn-sm" to="/app/results">
                  All
                </Link>
              </div>
            </div>
            <div className="card-body">
              {results.length === 0 ? (
                <p className="hint">Nothing here yet — your first result will show up after submission.</p>
              ) : (
                <div className="stack-sm">
                  {results.slice(0, 3).map((result) => (
                    <Link
                      key={result.id}
                      to={`/app/results/${result.attempt_id}`}
                      className="row"
                      style={{ gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}
                    >
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          display: 'grid',
                          placeItems: 'center',
                          background: 'var(--primary-soft)',
                          color: 'var(--primary)',
                          fontWeight: 700,
                          fontSize: 12,
                          flex: '0 0 auto',
                        }}
                      >
                        {result.percentage}%
                      </div>
                      <div className="grow">
                        <div className="small strong wrap-anywhere">{result.test_title}</div>
                        <div className="hint" style={{ fontSize: 11.5 }}>
                          {result.score}/{result.max_score} marks · {timeTakenLabel(result.time_taken_seconds)} ·{' '}
                          {relativeTime(result.created_at)}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
