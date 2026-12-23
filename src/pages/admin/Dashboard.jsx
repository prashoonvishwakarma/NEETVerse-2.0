import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileQuestion,
  ImagePlus,
  PenSquare,
  RefreshCw,
  Users,
} from 'lucide-react';
import { db } from '../../data/db';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { SUBJECTS, SUBJECT_META } from '../../lib/constants';
import { formatNumber, percent, relativeTime, truncate } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  ProgressBar,
  StatCard,
} from '../../components/ui';
import { BarChart, Donut } from '../../components/charts';

export default function AdminDashboard() {
  const { profile } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [counts, tests, students, results, activity] = await Promise.all([
        db.questions.counts(),
        db.tests.list(),
        db.profiles.list(),
        db.results.listAll(),
        db.activity.list(6),
      ]);
      setData({ counts, tests, students, results, activity });
    } catch (error) {
      toast.error(error.message || 'Could not load the dashboard.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    if (!data) return null;
    const { counts, tests, students, results } = data;
    const publishedTests = tests.filter((t) => t.status === 'published').length;
    const avg =
      results.length
        ? Math.round((results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) / results.length) * 10) / 10
        : 0;

    const subjectTotals = {};
    results.forEach((result) => {
      (result.subject_breakdown || []).forEach((subject) => {
        const bucket = subjectTotals[subject.subject] || { subject: subject.subject, percent: 0, count: 0, attempts: 0 };
        bucket.percent += Number(subject.percentage || 0);
        bucket.count += subject.correct || 0;
        bucket.attempts += (subject.correct || 0) + (subject.incorrect || 0) + (subject.unattempted || 0);
        subjectTotals[subject.subject] = bucket;
      });
    });
    const subjectPerformance = SUBJECTS.map((subject) => {
      const bucket = subjectTotals[subject];
      const rows = (results || []).filter((r) =>
        (r.subject_breakdown || []).some((s) => s.subject === subject)
      ).length;
      return {
        label: subject.slice(0, 4),
        value: bucket && rows ? Math.round((bucket.percent / rows) * 10) / 10 : 0,
        color: SUBJECT_META[subject].color,
      };
    });

    const hardest = [...results].sort((a, b) => Number(a.percentage) - Number(b.percentage))[0];

    return { publishedTests, avg, subjectPerformance, hardest, counts, tests, students, results };
  }, [data]);

  if (loading) return <LoadingBlock label="Loading your dashboard…" />;

  if (!stats) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Dashboard unavailable"
        description="We could not load your statistics. Try again in a moment."
        action={<Button icon={RefreshCw} onClick={load}>Retry</Button>}
      />
    );
  }

  const { counts, tests, students, results, activity } = data;
  const firstName = String(profile?.full_name || 'there').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>
            {greeting}, {firstName}
          </h1>
          <p className="hint">
            {counts.total} questions, {tests.length} tests and {students.length} students are live in NEETVerse.
          </p>
        </div>
        <div className="row wrap">
          <Link className="btn btn-outline" to="/admin/questions/new">
            <PenSquare size={16} /> New question
          </Link>
          <Link className="btn btn-primary" to="/admin/tests/new">
            <ClipboardList size={16} /> Build a test
          </Link>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard
          icon={FileQuestion}
          label="Total questions"
          value={formatNumber(counts.total)}
          foot={<span>{counts.published} published · {counts.drafts} drafts</span>}
        />
        <StatCard
          icon={Users}
          label="Students"
          value={formatNumber(students.length)}
          foot={<span>{students.filter((s) => s.attempts > 0).length} active test takers</span>}
          tone="#34d399"
        />
        <StatCard
          icon={BookOpen}
          label="Tests"
          value={formatNumber(tests.length)}
          foot={<span>{stats.publishedTests} published</span>}
          tone="#60a5fa"
        />
        <StatCard
          icon={CheckCircle2}
          label="Attempts evaluated"
          value={formatNumber(results.length)}
          foot={<span>Average score {stats.avg}%</span>}
          tone="#a78bfa"
        />
      </div>

      <div className="split">
        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Performance overview</h3>
              <div className="right">
                <Badge tone="neutral">Average by subject</Badge>
              </div>
            </div>
            <div className="card-body">
              {results.length ? (
                <>
                  <BarChart data={stats.subjectPerformance} suffix="%" height={200} />
                  <div className="divider" />
                  <div className="stack-sm">
                    {SUBJECTS.map((subject) => {
                      const value = stats.subjectPerformance.find((s) => s.label === subject.slice(0, 4))?.value || 0;
                      const total = counts.bySubject[subject] || 0;
                      return (
                        <div className="subject-row" key={subject}>
                          <span className="name">{subject}</span>
                          <div className="bar">
                            <ProgressBar value={value} tone={SUBJECT_META[subject].color} />
                          </div>
                          <span className="val">{value}%</span>
                          <span className="val" style={{ width: 74 }}>
                            {total} Qs
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={BarChart3}
                  title="No attempts yet"
                  description="Publish a test and your first submissions will build this chart."
                  action={<Link className="btn btn-sm btn-primary" to="/admin/tests/new">Build a test</Link>}
                />
              )}
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Recent results</h3>
              <div className="right">
                <Link className="btn btn-ghost btn-sm" to="/admin/results">
                  View all <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>
            {results.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Test</th>
                      <th>Score</th>
                      <th>Accuracy</th>
                      <th className="t-right">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.slice(0, 5).map((result) => (
                      <tr key={result.id}>
                        <td>
                          <div className="cell-main">{result.student_name}</div>
                          <div className="cell-sub">{result.student_email}</div>
                        </td>
                        <td className="wrap-anywhere" style={{ maxWidth: 240 }}>
                          {truncate(result.test_title, 40)}
                        </td>
                        <td>
                          <span className="strong mono">{result.score}</span>
                          <span className="muted mono"> / {result.max_score}</span>
                          <div className="cell-sub">{result.percentage}%</div>
                        </td>
                        <td>{result.accuracy}%</td>
                        <td className="t-right muted small">{relativeTime(result.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={ClipboardList}
                title="No results yet"
                description="Results appear here automatically once students submit a published test."
              />
            )}
          </Card>
        </div>

        <div className="stack">
          <Card>
            <div className="card-head">
              <h3>Question mix</h3>
            </div>
            <div className="card-body" style={{ display: 'grid', placeItems: 'center', gap: 18 }}>
              <Donut
                segments={SUBJECTS.map((subject) => ({
                  label: subject,
                  value: counts.bySubject[subject] || 0,
                  color: SUBJECT_META[subject].color,
                }))}
                centerLabel="questions"
                centerValue={counts.total}
                size={158}
              />
              <div className="stack-sm" style={{ width: '100%' }}>
                {SUBJECTS.map((subject) => (
                  <div className="row" key={subject} style={{ fontSize: 12.5 }}>
                    <i
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 3,
                        background: SUBJECT_META[subject].color,
                        display: 'block',
                      }}
                    />
                    <span className="grow">{subject}</span>
                    <span className="muted mono">
                      {counts.bySubject[subject] || 0} ·{' '}
                      {percent(counts.bySubject[subject] || 0, counts.total)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Recent activity</h3>
              <div className="right">
                <Activity size={15} className="muted" />
              </div>
            </div>
            <div className="card-body">
              {activity.length ? (
                <div className="stack-sm">
                  {activity.map((item) => (
                    <div key={item.id} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                      <div
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 99,
                          background: 'var(--primary)',
                          marginTop: 7,
                          flex: '0 0 auto',
                        }}
                      />
                      <div className="grow">
                        <div style={{ fontSize: 13 }}>
                          <b>{item.actor_name}</b> {item.action}
                        </div>
                        <div className="hint" style={{ fontSize: 12 }}>
                          {truncate(item.detail || '', 46)} · {relativeTime(item.created_at)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="hint">Activity will appear as you add questions and publish tests.</p>
              )}
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>Quick actions</h3>
            </div>
            <div className="card-body stack-sm">
              <Link className="btn btn-outline btn-block" to="/admin/photo-upload">
                <ImagePlus size={16} /> Upload question photos
              </Link>
              <Link className="btn btn-outline btn-block" to="/admin/students">
                <Users size={16} /> Manage students
              </Link>
              <Link className="btn btn-outline btn-block" to="/admin/results">
                <BarChart3 size={16} /> Open analytics
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
