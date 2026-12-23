import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Mail, Trash2, Users } from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Card,
  ConfirmDialog,
  EmptyState,
  ProgressBar,
  SearchInput,
  SkeletonRows,
  StatCard,
} from '../../components/ui';

export default function Students() {
  const toast = useToast();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        setStudents(await db.profiles.list({ search }));
      } catch (error) {
        toast.error(error.message || 'Could not load students.');
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [search, reloadKey, toast]);

  const remove = async () => {
    setBusy(true);
    try {
      await db.profiles.remove(confirm.id);
      toast.success('Student removed.');
      setConfirm(null);
      setReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(error.message || 'Could not remove that student.');
    } finally {
      setBusy(false);
    }
  };

  const active = students.filter((student) => student.attempts > 0).length;
  const average =
    students.length
      ? Math.round(
          (students.reduce((sum, student) => sum + Number(student.average_score || 0), 0) / students.length) * 10
        ) / 10
      : 0;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Students</h1>
          <p className="hint">Everyone enrolled in your NEET batch and how they are performing.</p>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard icon={Users} label="Total students" value={students.length} foot={<span>{active} have attempted a test</span>} />
        <StatCard
          icon={BarChart3}
          label="Average score"
          value={`${average}%`}
          foot={<span>Across all submitted attempts</span>}
          tone="#a78bfa"
        />
        <StatCard
          icon={Mail}
          label="Batch year"
          value={students.filter((student) => Number(student.target_year) === 2027).length || '—'}
          foot={<span>Targeting NEET 2027</span>}
          tone="#34d399"
        />
        <StatCard
          icon={Users}
          label="New this month"
          value={
            students.filter((student) => {
              const joined = new Date(student.created_at);
              const now = new Date();
              return joined.getMonth() === now.getMonth() && joined.getFullYear() === now.getFullYear();
            }).length
          }
          foot={<span>Joined in the last 30 days</span>}
          tone="#60a5fa"
        />
      </div>

      <Card>
        <div className="card-head">
          <h3>Batch roster</h3>
          <div className="right">
            <SearchInput value={search} onChange={setSearch} placeholder="Search name or email…" />
          </div>
        </div>

        {loading ? (
          <SkeletonRows rows={5} height={52} />
        ) : students.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search ? 'No students match that search' : 'No students yet'}
            description={
              search
                ? 'Try a different name or email address.'
                : 'Students appear here as soon as they create an account.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Target</th>
                  <th>Attempts</th>
                  <th style={{ width: 220 }}>Average score</th>
                  <th>Joined</th>
                  <th className="t-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="row" style={{ gap: 10 }}>
                        <Avatar name={student.full_name} size={34} />
                        <div>
                          <div className="cell-main">{student.full_name}</div>
                          <div className="cell-sub">{student.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge tone="neutral">NEET {student.target_year || '—'}</Badge>
                    </td>
                    <td className="mono">{student.attempts ?? 0}</td>
                    <td>
                      <div className="subject-row" style={{ gap: 10 }}>
                        <div className="bar">
                          <ProgressBar value={student.average_score || 0} />
                        </div>
                        <span className="val">{student.average_score || 0}%</span>
                      </div>
                    </td>
                    <td className="muted small">{formatDate(student.created_at)}</td>
                    <td>
                      <div className="row-actions">
                        <Link
                          className="btn btn-ghost btn-icon btn-sm"
                          to={`/admin/results?student=${student.id}`}
                          title="View results"
                          aria-label={`View results for ${student.full_name}`}
                        >
                          <BarChart3 size={15} />
                        </Link>
                        <button
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => setConfirm(student)}
                          title="Remove student"
                          aria-label={`Remove ${student.full_name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Remove this student?"
        message={`${confirm?.full_name || 'This student'} will be removed from the roster along with their attempts and results. This cannot be undone.`}
        confirmLabel="Remove student"
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={busy}
      />
    </div>
  );
}
