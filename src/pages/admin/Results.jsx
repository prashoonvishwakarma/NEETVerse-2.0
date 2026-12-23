import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, BarChart3, Download, Target, Timer, X } from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { download, formatDate, timeTakenLabel, truncate } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  SearchInput,
  SkeletonRows,
  StatCard,
  Tabs,
} from '../../components/ui';

export default function Results() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const studentFilter = searchParams.get('student');

  const [results, setResults] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [testFilter, setTestFilter] = useState('');
  const [tab, setTab] = useState('all');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([db.results.listAll(), db.tests.list()])
      .then(([resultRows, testRows]) => {
        if (!alive) return;
        setResults(resultRows);
        setTests(testRows);
      })
      .catch((error) => toast.error(error.message || 'Could not load results.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return results
      .filter((row) => (studentFilter ? row.student_id === studentFilter : true))
      .filter((row) => (testFilter ? row.test_id === testFilter : true))
      .filter((row) => (term ? `${row.student_name} ${row.test_title}`.toLowerCase().includes(term) : true));
  }, [results, search, testFilter, studentFilter]);

  const stats = useMemo(() => {
    if (!filtered.length) return { avg: 0, best: 0, accuracy: 0, time: 0 };
    return {
      avg: Math.round((filtered.reduce((sum, r) => sum + Number(r.percentage || 0), 0) / filtered.length) * 10) / 10,
      best: Math.max(...filtered.map((r) => Number(r.percentage || 0))),
      accuracy:
        Math.round((filtered.reduce((sum, r) => sum + Number(r.accuracy || 0), 0) / filtered.length) * 10) / 10,
      time: Math.round(filtered.reduce((sum, r) => sum + Number(r.time_taken_seconds || 0), 0) / filtered.length),
    };
  }, [filtered]);

  const sorted = useMemo(() => {
    const rows = [...filtered];
    if (tab === 'top') return rows.sort((a, b) => Number(b.percentage) - Number(a.percentage));
    if (tab === 'needs-help') return rows.sort((a, b) => Number(a.percentage) - Number(b.percentage));
    return rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [filtered, tab]);

  const exportCsv = () => {
    const header = 'Student,Email,Test,Score,Max,Percentage,Accuracy,Correct,Incorrect,Unattempted,Submitted\n';
    const body = sorted
      .map((row) =>
        [
          `"${row.student_name}"`,
          `"${row.student_email}"`,
          `"${row.test_title}"`,
          row.score,
          row.max_score,
          row.percentage,
          row.accuracy,
          row.correct_count,
          row.incorrect_count,
          row.unattempted_count,
          new Date(row.created_at).toISOString(),
        ].join(',')
      )
      .join('\n');
    download('neetverse-results.csv', header + body, 'text/csv');
    toast.success('Results exported as CSV.');
  };

  const studentName = studentFilter ? results.find((r) => r.student_id === studentFilter)?.student_name : null;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Results & Analytics</h1>
          <p className="hint">
            Automatic evaluation of every attempt, with subject-wise marks and accuracy.
          </p>
        </div>
        <div className="row wrap">
          <Button variant="outline" icon={Download} onClick={exportCsv} disabled={!sorted.length}>
            Export CSV
          </Button>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard icon={BarChart3} label="Attempts" value={filtered.length} foot={<span>{tests.length} tests in total</span>} />
        <StatCard icon={Target} label="Average score" value={`${stats.avg}%`} foot={<span>Across filtered attempts</span>} tone="#a78bfa" />
        <StatCard icon={Target} label="Best score" value={`${stats.best}%`} foot={<span>Top attempt in view</span>} tone="#34d399" />
        <StatCard
          icon={Timer}
          label="Average time"
          value={timeTakenLabel(stats.time)}
          foot={<span>Per attempt</span>}
          tone="#60a5fa"
        />
      </div>

      <Card>
        <div className="card-body">
          <div className="toolbar">
            <SearchInput className="grow" value={search} onChange={setSearch} placeholder="Search student or test…" />
            <select
              className="select"
              style={{ width: 'auto', maxWidth: 320 }}
              value={testFilter}
              onChange={(event) => setTestFilter(event.target.value)}
            >
              <option value="">All tests</option>
              {tests.map((test) => (
                <option key={test.id} value={test.id}>
                  {test.title}
                </option>
              ))}
            </select>
            {studentFilter ? (
              <Button
                size="sm"
                variant="ghost"
                icon={X}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('student');
                  setSearchParams(next);
                }}
              >
                {studentName || 'Student'} filter
              </Button>
            ) : null}
          </div>
          <Tabs
            tabs={[
              { value: 'all', label: 'Newest first' },
              { value: 'top', label: 'Top scores' },
              { value: 'needs-help', label: 'Needs support' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {loading ? (
          <SkeletonRows rows={5} height={54} />
        ) : sorted.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No results yet"
            description="Once students submit a published test, their scores and analysis appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Test</th>
                  <th>Score</th>
                  <th>Accuracy</th>
                  <th>Breakdown</th>
                  <th>Time</th>
                  <th className="t-right">Submitted</th>
                  <th className="t-right"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="row" style={{ gap: 9 }}>
                        <Avatar name={row.student_name} size={30} />
                        <div>
                          <div className="cell-main">{row.student_name}</div>
                          <div className="cell-sub">{row.student_email}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ maxWidth: 240 }} className="wrap-anywhere">
                      {truncate(row.test_title, 40)}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <b className="mono">{row.score}</b>
                        <span className="muted mono">/{row.max_score}</span>
                        <Badge tone={Number(row.percentage) >= 50 ? 'success' : 'danger'}>{row.percentage}%</Badge>
                      </div>
                    </td>
                    <td className="mono">{row.accuracy}%</td>
                    <td>
                      <div className="row" style={{ gap: 6, fontSize: 12 }}>
                        <Badge tone="success">{row.correct_count}✓</Badge>
                        <Badge tone="danger">{row.incorrect_count}✕</Badge>
                        <Badge tone="neutral">{row.unattempted_count}–</Badge>
                      </div>
                    </td>
                    <td className="muted small">{timeTakenLabel(row.time_taken_seconds)}</td>
                    <td className="t-right muted small">{formatDate(row.created_at, true)}</td>
                    <td>
                      <Link className="btn btn-ghost btn-icon btn-sm" to={`/admin/results/${row.attempt_id}`} aria-label="Open result">
                        <ArrowUpRight size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
