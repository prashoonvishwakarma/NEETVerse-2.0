import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileQuestion, Plus, Search } from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { CHAPTERS, DIFFICULTIES, QUESTION_TYPES, SUBJECTS } from '../../lib/constants';
import { truncate } from '../../lib/utils';
import { Badge, Button, DifficultyBadge, EmptyState, Modal, Spinner } from '../ui';

export default function QuestionPicker({ open, onClose, onAdd, excludeIds = [] }) {
  const toast = useToast();
  const [filters, setFilters] = useState({ subject: '', chapter: '', difficulty: '', type: '', search: '' });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState([]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    db.questions
      .all({ status: 'published', ...filters })
      .then((result) => {
        if (alive) setRows(result);
      })
      .catch((error) => toast.error(error.message || 'Could not load questions.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, filters, toast]);

  useEffect(() => {
    if (!open) {
      setPicked([]);
      setFilters({ subject: '', chapter: '', difficulty: '', type: '', search: '' });
    }
  }, [open]);

  const visible = useMemo(() => rows.filter((row) => !excludeIds.includes(row.id)), [rows, excludeIds]);
  const chapters = filters.subject ? CHAPTERS[filters.subject] || [] : [];

  const toggle = (id) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const add = () => {
    const chosen = visible.filter((row) => picked.includes(row.id));
    if (!chosen.length) {
      toast.info('Select at least one question first.');
      return;
    }
    onAdd(chosen);
    setPicked([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add questions from the bank"
      wide
      footer={
        <>
          <span className="hint grow">
            {picked.length ? `${picked.length} selected` : 'Only published questions can be added'}
          </span>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon={Plus} onClick={add} disabled={!picked.length}>
            Add {picked.length || ''} question{picked.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="toolbar">
        <div className="search grow">
          <Search />
          <input
            className="input"
            value={filters.search}
            onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
            placeholder="Search questions…"
          />
        </div>
        <select
          className="select"
          style={{ width: 'auto' }}
          value={filters.subject}
          onChange={(event) =>
            setFilters((prev) => ({ ...prev, subject: event.target.value, chapter: '' }))
          }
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
          disabled={!filters.subject}
          onChange={(event) => setFilters((prev) => ({ ...prev, chapter: event.target.value }))}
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
          onChange={(event) => setFilters((prev) => ({ ...prev, difficulty: event.target.value }))}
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
          onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}
        >
          <option value="">All types</option>
          {QUESTION_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="loading-block">
          <Spinner />
          <span className="hint">Loading questions…</span>
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={FileQuestion}
          title="No published questions found"
          description="Adjust the filters, or publish more questions from the Question Bank first."
        />
      ) : (
        <div className="stack-sm" style={{ maxHeight: 430, overflowY: 'auto', paddingRight: 4 }}>
          {visible.map((row) => {
            const isPicked = picked.includes(row.id);
            return (
              <label
                key={row.id}
                className="answer-row"
                style={{
                  borderColor: isPicked ? 'var(--primary)' : undefined,
                  background: isPicked ? 'var(--primary-soft)' : undefined,
                }}
              >
                <input type="checkbox" checked={isPicked} onChange={() => toggle(row.id)} />
                <div className="grow">
                  <div className="small" style={{ fontWeight: 500, lineHeight: 1.55 }}>
                    {truncate(row.question_text, 150)}
                  </div>
                  <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                    <Badge tone="brand">{row.subject}</Badge>
                    <span className="hint" style={{ fontSize: 11.5 }}>
                      {row.chapter}
                    </span>
                    <DifficultyBadge level={row.difficulty} />
                  </div>
                </div>
                <span className="hint mono" style={{ flex: '0 0 auto' }}>
                  +{row.marks}
                </span>
                {isPicked ? <CheckCircle2 size={16} style={{ color: 'var(--primary)', flex: '0 0 auto' }} /> : null}
              </label>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
