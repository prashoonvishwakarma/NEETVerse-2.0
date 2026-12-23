import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BarChart3, Crosshair, RefreshCw, Target, TrendingUp } from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { timeTakenLabel, formatDate } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  StatCard,
} from '../../components/ui';
import { LineChart } from '../../components/charts';

export default function MyResults() {
  const toast = useToast();
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    db.results
      .listMine()
      .then((rows) => {
        if (alive) setResults(rows);
      })
      .catch((error) => toast.error(error.message || 'Could not load your results.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey, toast]);

  const stats = useMemo(() => {
    if (!results.length) return { avg: 0, best: 0, accuracy: 0 };
    return {
      avg: Math.round((results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) / results.length) * 10) / 10,
      best: Math.max(...results.map((r) => Number(r.percentage || 0))),
      accuracy: Math.round((results.reduce((sum, r) => sum + Number(r.accuracy || 0), 0) / results.length) * 10) / 10,
    };
  }, [results]);

  const trend = useMemo(
    () =>
      [...results]
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .slice(-8)
        .map((result) => ({
          label: new Date(result.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
          value: Number(result.percentage || 0),
        })),
    [results]
  );

  if (loading) return <LoadingBlock label="Loading your results…" />;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>My results</h1>
          <p className="hint">Every paper you have submitted, with a question-by-question review.</p>
        </div>
        <Button variant="outline" icon={RefreshCw} onClick={() => setReloadKey((k) => k + 1)}>
          Refresh
        </Button>
      </div>

      <div className="stat-grid">
        <StatCard icon={BarChart3} label="Attempts" value={results.length} foot={<span>Papers submitted</span>} />
        <StatCard icon={Target} label="Average score" value={`${stats.avg}%`} foot={<span>Across all attempts</span>} tone="#a78bfa" />
        <StatCard icon={TrendingUp} label="Best score" value={`${stats.best}%`} foot={<span>Personal best</span>} tone="#34d399" />
        <StatCard icon={Crosshair} label="Accuracy" value={`${stats.accuracy}%`} foot={<span>Correct ÷ attempted</span>} tone="#60a5fa" />
      </div>

      {results.length === 0 ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="No results yet"
            description="Attempt a published test and your score, accuracy and review will appear here."
            action={<Link className="btn btn-primary btn-sm" to="/app/tests">Browse tests</Link>}
          />
        </Card>
      ) : (
        <>
          <Card>
            <div className="card-head">
              <h3>Score trend</h3>
              <div className="right">
                <Badge tone="neutral">Last {trend.length} attempts</Badge>
              </div>
            </div>
            <div className="card-body">
              <LineChart points={trend} suffix="%" height={180} />
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>All attempts</h3>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Score</th>
                    <th>Accuracy</th>
                    <th>Correct</th>
                    <th>Time</th>
                    <th>Submitted</th>
                    <th className="t-right"></th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result) => (
                    <tr key={result.id}>
                      <td style={{ maxWidth: 320 }}>
                        <div className="cell-main wrap-anywhere">{result.test_title}</div>
                      </td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <b className="mono">{result.score}</b>
                          <span className="muted mono">/{result.max_score}</span>
                          <Badge tone={Number(result.percentage) >= 50 ? 'success' : 'danger'}>
                            {result.percentage}%
                          </Badge>
                        </div>
                      </td>
                      <td className="mono">{result.accuracy}%</td>
                      <td>
                        <div className="row" style={{ gap: 5 }}>
                          <Badge tone="success">{result.correct_count}</Badge>
                          <Badge tone="danger">{result.incorrect_count}</Badge>
                          <Badge tone="neutral">{result.unattempted_count}</Badge>
                        </div>
                      </td>
                      <td className="muted small">{timeTakenLabel(result.time_taken_seconds)}</td>
                      <td className="muted small">{formatDate(result.created_at, true)}</td>
                      <td>
                        <Link className="btn btn-ghost btn-icon btn-sm" to={`/app/results/${result.attempt_id}`} aria-label="Review attempt">
                          <ArrowUpRight size={15} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
