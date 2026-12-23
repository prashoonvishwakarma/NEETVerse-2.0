import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, FileQuestion, Pencil, Plus, Trash2 } from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { CHAPTERS, DIFFICULTIES, QUESTION_TYPES, SUBJECTS, TYPE_SHORT } from '../../lib/constants';
import { truncate } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DifficultyBadge,
  EmptyState,
  Modal,
  Pagination,
  SearchInput,
  SkeletonRows,
} from '../../components/ui';
import QuestionPreview from '../../components/questions/QuestionPreview';

const PAGE_SIZE = 8;

export default function QuestionBank() {
  const toast = useToast();
  const navigate = useNavigate();

  const [filters, setFilters] = useState({ search: '', subject: '', chapter: '', difficulty: '', type: '', status: '' });
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState([]);
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput }));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    db.questions
      .list({ ...filters, page, pageSize: PAGE_SIZE })
      .then((result) => {
        if (!alive) return;
        setRows(result.rows);
        setTotal(result.total);
      })
      .catch((error) => toast.error(error.message || 'Could not load questions.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [filters, page, reloadKey, toast]);

  useEffect(() => {
    setSelected([]);
  }, [filters, page, reloadKey]);

  const chapters = filters.subject ? CHAPTERS[filters.subject] || [] : [];
  const hasFilters = Object.values(filters).some(Boolean);
  const allOnPageSelected = rows.length > 0 && rows.every((row) => selected.includes(row.id));

  const toggleAll = () => {
    if (allOnPageSelected) {
      setSelected((prev) => prev.filter((id) => !rows.some((row) => row.id === id)));
    } else {
      setSelected((prev) => [...new Set([...prev, ...rows.map((row) => row.id)])]);
    }
  };

  const remove = async (ids) => {
    setDeleting(true);
    try {
      await db.questions.remove(ids);
      toast.success(`${ids.length} question${ids.length === 1 ? '' : 's'} deleted.`);
      setConfirm(null);
      setSelected([]);
      setPage(1);
      setReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(error.message || 'Could not delete those questions.');
    } finally {
      setDeleting(false);
    }
  };

  const activeFilterChips = useMemo(
    () =>
      Object.entries(filters)
        .filter(([, value]) => Boolean(value))
        .map(([key, value]) => ({ key, value })),
    [filters]
  );

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Question Bank</h1>
          <p className="hint">
            {loading ? 'Loading…' : `${total} question${total === 1 ? '' : 's'} match your filters.`}
          </p>
        </div>
        <Link className="btn btn-primary" to="/admin/questions/new">
          <Plus size={16} /> New question
        </Link>
      </div>

      <Card>
        <div className="card-body">
          <div className="toolbar">
            <SearchInput
              className="grow"
              value={searchInput}
              onChange={setSearchInput}
              placeholder="Search question text, chapter or topic…"
            />
            <select
              className="select"
              style={{ width: 'auto' }}
              value={filters.subject}
              onChange={(e) => setFilters((prev) => ({ ...prev, subject: e.target.value, chapter: '' }))}
            >
              <option value="">All subjects</option>
              {SUBJECTS.map((subject) => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={filters.chapter}
              onChange={(e) => setFilters((prev) => ({ ...prev, chapter: e.target.value }))}
              disabled={!filters.subject}
            >
              <option value="">All chapters</option>
              {chapters.map((chapter) => (
                <option key={chapter} value={chapter}>
                  {chapter}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={filters.difficulty}
              onChange={(e) => setFilters((prev) => ({ ...prev, difficulty: e.target.value }))}
            >
              <option value="">Any difficulty</option>
              {DIFFICULTIES.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={filters.type}
              onChange={(e) => setFilters((prev) => ({ ...prev, type: e.target.value }))}
            >
              <option value="">All types</option>
              {QUESTION_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="">Any status</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <div className="row wrap" style={{ gap: 8 }}>
            {activeFilterChips.length ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFilters({ search: '', subject: '', chapter: '', difficulty: '', type: '', status: '' });
                  setSearchInput('');
                }}
              >
                Clear filters
              </Button>
            ) : null}
            {selected.length ? (
              <>
                <Badge tone="brand">{selected.length} selected</Badge>
                <Button
                  size="sm"
                  variant="danger"
                  icon={Trash2}
                  onClick={() => setConfirm({ ids: selected, label: `${selected.length} selected questions` })}
                >
                  Delete selected
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {loading ? (
          <SkeletonRows rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={FileQuestion}
            title={hasFilters ? 'No questions match those filters' : 'Your question bank is empty'}
            description={
              hasFilters
                ? 'Try a different subject, chapter or search term — or clear the filters.'
                : 'Create your first MCQ, assertion–reason or numerical question to get started.'
            }
            action={
              <Link className="btn btn-sm btn-primary" to="/admin/questions/new">
                <Plus size={14} /> Create a question
              </Link>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>
                      <input type="checkbox" checked={allOnPageSelected} onChange={toggleAll} aria-label="Select all" />
                    </th>
                    <th>Question</th>
                    <th>Type</th>
                    <th>Difficulty</th>
                    <th>Marks</th>
                    <th>Status</th>
                    <th className="t-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.includes(row.id)}
                          onChange={() =>
                            setSelected((prev) =>
                              prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id]
                            )
                          }
                          aria-label="Select question"
                        />
                      </td>
                      <td style={{ maxWidth: 420 }}>
                        <div className="cell-main wrap-anywhere">{truncate(row.question_text, 110)}</div>
                        <div className="cell-sub">
                          {row.subject} · {row.chapter}
                          {row.topic ? ` · ${row.topic}` : ''}
                        </div>
                      </td>
                      <td>
                        <Badge tone="neutral">{TYPE_SHORT[row.question_type] || 'MCQ'}</Badge>
                      </td>
                      <td>
                        <DifficultyBadge level={row.difficulty} />
                      </td>
                      <td className="mono nowrap">
                        +{row.marks}
                        <span className="muted"> / −{Math.abs(row.negative_marks || 0)}</span>
                      </td>
                      <td>
                        <Badge tone={row.status === 'published' ? 'success' : 'warn'}>{row.status}</Badge>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="btn btn-ghost btn-icon btn-sm"
                            onClick={() => setPreview(row)}
                            title="Preview"
                            aria-label="Preview question"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            className="btn btn-ghost btn-icon btn-sm"
                            onClick={() => navigate(`/admin/questions/${row.id}/edit`)}
                            title="Edit"
                            aria-label="Edit question"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className="btn btn-ghost btn-icon btn-sm"
                            onClick={() => setConfirm({ ids: [row.id], label: 'this question' })}
                            title="Delete"
                            aria-label="Delete question"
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
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
          </>
        )}
      </Card>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Question preview" wide>
        {preview ? <QuestionPreview question={preview} /> : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete questions?"
        message={`This permanently removes ${confirm?.label || 'the selected questions'} and detaches them from any test. This cannot be undone.`}
        onClose={() => setConfirm(null)}
        onConfirm={() => remove(confirm.ids)}
        loading={deleting}
      />
    </div>
  );
}
