import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarClock,
  Clock,
  Eye,
  FilePlus2,
  Pencil,
  Rocket,
  RotateCcw,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { durationLabel, formatDate, truncate } from '../../lib/utils';
import {
  Badge,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  SkeletonRows,
  Tabs,
} from '../../components/ui';
import TestPreview from '../../components/tests/TestPreview';

export default function Tests() {
  const toast = useToast();
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTests(await db.tests.list());
    } catch (error) {
      toast.error(error.message || 'Could not load tests.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const openPreview = async (id) => {
    setPreviewLoading(true);
    setPreview({ test: null, questions: [] });
    try {
      const test = await db.tests.get(id);
      setPreview({ test, questions: test?.questions || [] });
    } catch (error) {
      toast.error(error.message || 'Could not load that test.');
      setPreview(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const setStatus = async (test, status) => {
    setBusy(true);
    try {
      await db.tests.setStatus(test.id, status);
      toast.success(status === 'published' ? 'Test published.' : 'Test moved back to draft.');
      setReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(error.message || 'Could not update the test.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await db.tests.remove(confirm.id);
      toast.success('Test deleted.');
      setConfirm(null);
      setReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(error.message || 'Could not delete the test.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = tests.filter((test) => (tab === 'all' ? true : test.status === tab));
  const counts = {
    all: tests.length,
    published: tests.filter((test) => test.status === 'published').length,
    draft: tests.filter((test) => test.status === 'draft').length,
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Tests</h1>
          <p className="hint">Draft, publish and track every paper you have built.</p>
        </div>
        <Link className="btn btn-primary" to="/admin/tests/new">
          <FilePlus2 size={16} /> Build a test
        </Link>
      </div>

      <div className="row between wrap">
        <Tabs
          tabs={[
            { value: 'all', label: 'All', count: counts.all },
            { value: 'published', label: 'Published', count: counts.published },
            { value: 'draft', label: 'Drafts', count: counts.draft },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <Card>
        {loading ? (
          <SkeletonRows rows={4} height={56} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={tab === 'draft' ? 'No drafts' : tab === 'published' ? 'Nothing published yet' : 'No tests yet'}
            description="Assemble a paper from the question bank, set the marking scheme and publish it to your students."
            action={
              <Link className="btn btn-sm btn-primary" to="/admin/tests/new">
                <FilePlus2 size={14} /> Build a test
              </Link>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Questions</th>
                  <th>Marks</th>
                  <th>Duration</th>
                  <th>Attempts</th>
                  <th>Status</th>
                  <th className="t-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((test) => (
                  <tr key={test.id}>
                    <td style={{ maxWidth: 360 }}>
                      <div className="cell-main wrap-anywhere">{truncate(test.title, 70)}</div>
                      <div className="cell-sub row" style={{ gap: 10 }}>
                        {test.scheduled_at ? (
                          <span className="row" style={{ gap: 4 }}>
                            <CalendarClock size={12} /> {formatDate(test.scheduled_at)}
                          </span>
                        ) : (
                          <span>Not scheduled</span>
                        )}
                        <span>Created {formatDate(test.created_at)}</span>
                      </div>
                    </td>
                    <td className="mono">{test.question_count}</td>
                    <td className="mono">{test.total_marks ?? test.question_count * test.default_marks}</td>
                    <td>
                      <span className="row" style={{ gap: 5 }}>
                        <Clock size={13} className="muted" /> {durationLabel(test.duration_minutes)}
                      </span>
                    </td>
                    <td>
                      <span className="row" style={{ gap: 5 }}>
                        <Users size={13} className="muted" /> {test.attempt_count}
                      </span>
                    </td>
                    <td>
                      <Badge tone={test.status === 'published' ? 'success' : 'warn'}>{test.status}</Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => openPreview(test.id)}
                          title="Preview"
                          aria-label="Preview test"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => setStatus(test, test.status === 'published' ? 'draft' : 'published')}
                          title={test.status === 'published' ? 'Unpublish' : 'Publish'}
                          aria-label={test.status === 'published' ? 'Unpublish test' : 'Publish test'}
                          disabled={busy}
                        >
                          {test.status === 'published' ? <RotateCcw size={15} /> : <Rocket size={15} />}
                        </button>
                        <Link
                          className="btn btn-ghost btn-icon btn-sm"
                          to={`/admin/tests/${test.id}/edit`}
                          title="Edit"
                          aria-label="Edit test"
                        >
                          <Pencil size={15} />
                        </Link>
                        <button
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => setConfirm(test)}
                          title="Delete"
                          aria-label="Delete test"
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

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.test?.title || 'Test preview'}
        wide
      >
        {previewLoading || !preview?.test ? (
          <div className="loading-block">
            <span className="spinner lg" />
          </div>
        ) : (
          <>
            <div className="row wrap" style={{ gap: 8, marginBottom: 16 }}>
              <Badge tone={preview.test.status === 'published' ? 'success' : 'warn'}>
                {preview.test.status}
              </Badge>
              <Badge tone="neutral">
                <Target size={12} /> {preview.test.question_count} questions
              </Badge>
              <Badge tone="neutral">+{preview.test.default_marks} / −{preview.test.default_negative}</Badge>
            </div>
            <TestPreview test={preview.test} questions={preview.questions} />
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete this test?"
        message={`“${confirm?.title || ''}” and all of its attempts will be removed. This cannot be undone.`}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={busy}
      />
    </div>
  );
}
