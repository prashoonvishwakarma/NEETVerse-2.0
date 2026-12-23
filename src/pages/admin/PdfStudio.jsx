import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  PenSquare,
  ScanLine,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { countPdfPages, extractPdf } from '../../lib/pdfImport';
import { parseQuestions, summariseQuestions } from '../../lib/questionParser';
import { markDuplicates } from '../../lib/duplicates';
import {
  ASSERTION_OPTIONS,
  CHAPTERS,
  DIFFICULTIES,
  SUBJECTS,
  TYPE_LABEL,
} from '../../lib/constants';
import { formatDate } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ProgressBar,
} from '../../components/ui';
import PdfViewer from '../../components/pdf/PdfViewer';

const defaultsSeed = {
  subject: 'Physics',
  chapter: CHAPTERS.Physics[0],
  difficulty: 'medium',
  marks: 4,
  negative_marks: 1,
};

function sizeLabel(bytes) {
  const value = Number(bytes) || 0;
  if (value > 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(value / 1024))} KB`;
}

function blankOptions() {
  return ['A', 'B', 'C', 'D'].map((id) => ({ id, text: '' }));
}

export default function PdfStudio() {
  const navigate = useNavigate();
  const toast = useToast();
  const fileRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [queue, setQueue] = useState([]);
  const [dragging, setDragging] = useState(false);

  const [defaults, setDefaults] = useState(defaultsSeed);
  const [stage, setStage] = useState('library');
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [activeDoc, setActiveDoc] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [fileInfo, setFileInfo] = useState(null);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const [viewer, setViewer] = useState(null);
  const [viewerLoading, setViewerLoading] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      setDocuments(await db.documents.list());
    } catch (err) {
      toast.error(err.message || 'Could not load your PDFs.');
    } finally {
      setLoadingDocs(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const summary = useMemo(() => summariseQuestions(candidates), [candidates]);
  const selected = candidates.filter((question) => question.include);
  const duplicateCount = candidates.filter((question) => question.duplicate).length;

  const updateDefault = (key, value) => {
    setDefaults((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'subject') next.chapter = CHAPTERS[value]?.[0] || '';
      return next;
    });
  };

  const applyDefaultsToAll = () => {
    setCandidates((prev) =>
      prev.map((question) => ({
        ...question,
        subject: defaults.subject,
        chapter: defaults.chapter,
        difficulty: defaults.difficulty,
        marks: Number(defaults.marks),
        negative_marks: Math.abs(Number(defaults.negative_marks)),
      }))
    );
    toast.info('Defaults applied to every extracted question.');
  };

  const uploadFiles = async (files) => {
    const list = Array.from(files || []).filter(Boolean);
    if (!list.length) return;
    setError('');

    for (const file of list) {
      const queueId = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (!/\.pdf$/i.test(file.name)) {
        toast.error(`${file.name} is not a PDF.`);
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        toast.error(`${file.name} is larger than 25 MB.`);
        continue;
      }

      setQueue((prev) => [...prev, { id: queueId, name: file.name, size: file.size, status: 'saving', percent: 20 }]);
      try {
        const pageCount = await countPdfPages(file).catch(() => null);
        setQueue((prev) =>
          prev.map((item) => (item.id === queueId ? { ...item, status: 'saving', percent: 65, pageCount } : item))
        );
        const record = await db.documents.add(file, { pageCount });
        setDocuments((prev) => [record, ...prev]);
        setQueue((prev) =>
          prev.map((item) => (item.id === queueId ? { ...item, status: 'done', percent: 100 } : item))
        );
      } catch (err) {
        setQueue((prev) =>
          prev.map((item) =>
            item.id === queueId ? { ...item, status: 'error', percent: 100, error: err.message } : item
          )
        );
        toast.error(err.message || `Could not store ${file.name}.`);
      }
    }

    if (fileRef.current) fileRef.current.value = '';
    setTimeout(() => setQueue((prev) => prev.filter((item) => item.status === 'error')), 2400);
  };

  const openViewer = async (doc) => {
    setViewerLoading(doc.id);
    try {
      const blob = await db.documents.file(doc.id);
      setViewer({ doc, blob });
    } catch (err) {
      toast.error(err.message || 'Could not open that PDF.');
    } finally {
      setViewerLoading(null);
    }
  };

  const extract = async (doc) => {
    setActiveDoc(doc);
    setStage('extracting');
    setCandidates([]);
    setImportResult(null);
    setError('');
    setProgress({ percent: 3, message: 'Opening the PDF…' });

    try {
      const blob = await db.documents.file(doc.id);
      const extracted = await extractPdf(blob, {
        onProgress: ({ percent, message }) => setProgress({ percent: percent || 0, message }),
      });

      setProgress({ percent: 62, message: 'Splitting the text into questions…' });
      const parsed = parseQuestions(extracted.text, defaults);

      setProgress({ percent: 78, message: 'Checking against the question bank…' });
      const hashes = await db.questions.hashes();
      const withDuplicates = await markDuplicates(parsed, hashes);

      setCandidates(withDuplicates);
      setFileInfo({
        name: doc.name,
        pages: extracted.pageCount,
        ocrPages: extracted.ocrPages,
        truncated: extracted.truncated,
        docId: doc.id,
      });

      if (!parsed.length) {
        setError(
          'The PDF opened but no numbered questions could be found. If this paper numbers questions differently, the text can still be pasted into the Question Creator.'
        );
        setStage('library');
        return;
      }

      setStage('review');
      setProgress({ percent: 100, message: 'Done' });
    } catch (err) {
      setError(err.message || 'Could not read that PDF.');
      setStage('library');
    }
  };

  const update = (id, patch) =>
    setCandidates((prev) => prev.map((term) => (term.id === id ? { ...term, ...patch } : term)));

  const updateOption = (id, optionId, text) =>
    setCandidates((prev) =>
      prev.map((question) =>
        question.id === id
          ? {
              ...question,
              options: question.options.map((option) =>
                option.id === optionId ? { ...option, text } : option
              ),
            }
          : question
      )
    );

  const changeType = (question, type) => {
    let options = question.options;
    let correctOption = question.correct_option;
    let correctOptions = question.correct_options || [];

    if (type === 'numerical') {
      options = [];
      correctOption = null;
      correctOptions = [];
    } else if (type === 'assertion_reason') {
      options = ASSERTION_OPTIONS.map((option) => ({ ...option }));
      correctOptions = [];
      correctOption = correctOption || 'A';
    } else {
      options = options.length >= 2 ? options : blankOptions();
      if (type === 'multiple_select') {
        correctOption = null;
        correctOptions = correctOptions.length ? correctOptions : correctOption ? [correctOption] : [];
      } else {
        correctOptions = [];
        correctOption = correctOption || (correctOptions[0] ?? 'A');
      }
    }
    update(question.id, { question_type: type, options, correct_option: correctOption, correct_options: correctOptions });
  };

  const selectAll = (value) => setCandidates((prev) => prev.map((question) => ({ ...question, include: value })));
  const selectSafe = () =>
    setCandidates((prev) => prev.map((question) => ({ ...question, include: !question.duplicate })));

  const isReady = (question) => {
    if (question.question_text.trim().length < 10) return false;
    if (question.question_type === 'numerical') return question.correct_value !== null && question.correct_value !== '';
    if (question.question_type === 'multiple_select') return (question.correct_options || []).length >= 1;
    if (question.question_type === 'assertion_reason') return Boolean(question.correct_option);
    return question.options.length >= 2 && question.options.every((option) => option.text.trim()) && Boolean(question.correct_option);
  };

  const importSelected = async () => {
    const picked = selected.filter(isReady);
    if (!picked.length) {
      toast.error('Nothing is ready to import — finish the highlighted questions first.');
      return;
    }
    setImporting(true);
    try {
      const { rows, skipped } = await db.questions.importMany(picked);
      if (fileInfo?.docId) await db.documents.markImported(fileInfo.docId, rows.length).catch(() => {});
      setImportResult({ imported: rows.length, skipped, unfinished: selected.length - picked.length });
      setStage('imported');
      await loadDocuments();
      toast.success(`${rows.length} question${rows.length === 1 ? '' : 's'} imported to the bank.`);
    } catch (err) {
      toast.error(err.message || 'Could not import those questions.');
    } finally {
      setImporting(false);
    }
  };

  const removeDocument = async () => {
    setBusy(true);
    try {
      await db.documents.remove(confirm.id);
      setDocuments((prev) => prev.filter((doc) => doc.id !== confirm.id));
      if (activeDoc?.id === confirm.id) {
        setActiveDoc(null);
        setStage('library');
        setCandidates([]);
      }
      toast.success('PDF removed.');
      setConfirm(null);
    } catch (err) {
      toast.error(err.message || 'Could not remove that PDF.');
    } finally {
      setBusy(false);
    }
  };

  const chapters = CHAPTERS[defaults.subject] || [];

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>PDF Studio</h1>
          <p className="hint">
            Upload question papers, read them in the built-in viewer, extract questions and review the
            batch before it reaches the bank.
          </p>
        </div>
        <div className="row wrap">
          <Button variant="outline" icon={PenSquare} onClick={() => navigate('/admin/questions/new')}>
            Create manually
          </Button>
          <Button variant="primary" icon={UploadCloud} onClick={() => fileRef.current?.click()}>
            Upload PDFs
          </Button>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card>
          <div className="card-head">
            <h3>Upload</h3>
            <div className="right">
              <Badge tone="neutral">PDF · 25 MB each · multiple files</Badge>
            </div>
          </div>
          <div className="card-body">
            <div
              className={`dropzone ${dragging ? 'over' : ''}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                uploadFiles(event.dataTransfer.files);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') fileRef.current?.click();
              }}
            >
              <div className="ico">
                <UploadCloud size={22} />
              </div>
              <div style={{ fontWeight: 600 }}>Drop question papers here</div>
              <p className="hint">Text or scanned PDFs · several files at once</p>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                hidden
                onChange={(event) => uploadFiles(event.target.files)}
              />
            </div>

            {queue.length ? (
              <div className="stack-sm" style={{ marginTop: 14 }}>
                {queue.map((item) => (
                  <div className="queue-item" key={item.id}>
                    {item.status === 'done' ? (
                      <CheckCircle2 size={15} style={{ color: '#10b981', flex: '0 0 auto' }} />
                    ) : item.status === 'error' ? (
                      <AlertTriangle size={15} style={{ color: '#ef4444', flex: '0 0 auto' }} />
                    ) : (
                      <Loader2 size={15} className="spinner" style={{ animation: 'spin .9s linear infinite', flex: '0 0 auto' }} />
                    )}
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="doc-title">{item.name}</div>
                      <div className="doc-sub">
                        {item.status === 'error'
                          ? item.error
                          : item.status === 'done'
                          ? `Saved${item.pageCount ? ` · ${item.pageCount} pages` : ''}`
                          : 'Saving to your library…'}
                      </div>
                    </div>
                    <span className="hint mono" style={{ fontSize: 11.5 }}>
                      {sizeLabel(item.size)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {error ? (
              <div className="row" style={{ gap: 10, marginTop: 14, alignItems: 'flex-start' }}>
                <AlertTriangle size={16} style={{ color: '#ef4444', marginTop: 2, flex: '0 0 auto' }} />
                <span className="hint" style={{ color: 'var(--text-2)' }}>{error}</span>
              </div>
            ) : null}
          </div>
        </Card>

        <Card>
          <div className="card-head">
            <h3>Defaults for extraction</h3>
          </div>
          <div className="card-body">
            <div className="form-grid">
              <div className="field">
                <label className="label">Subject</label>
                <select className="select" value={defaults.subject} onChange={(event) => updateDefault('subject', event.target.value)}>
                  {SUBJECTS.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label">Chapter</label>
                <select className="select" value={defaults.chapter} onChange={(event) => updateDefault('chapter', event.target.value)}>
                  {chapters.map((chapter) => (
                    <option key={chapter} value={chapter}>
                      {chapter}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label">Difficulty</label>
                <select className="select" value={defaults.difficulty} onChange={(event) => updateDefault('difficulty', event.target.value)}>
                  {DIFFICULTIES.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label">Marks</label>
                <input
                  className="input"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={defaults.marks}
                  onChange={(event) => updateDefault('marks', event.target.value)}
                />
              </div>
              <div className="field">
                <label className="label">Negative marks</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.5"
                  value={defaults.negative_marks}
                  onChange={(event) => updateDefault('negative_marks', event.target.value)}
                />
              </div>
            </div>
            <p className="hint">
              Applied to every extracted question. Anything can be corrected per question, and the bar in
              the review step retags the whole paper at once.
            </p>
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <h3>Your PDFs</h3>
          <div className="right">
            <Badge tone="neutral">{documents.length} stored</Badge>
          </div>
        </div>
        {loadingDocs ? (
          <div className="loading-block">
            <span className="spinner lg" />
          </div>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No PDFs yet"
            description="Upload a paper above. Files stay in your library so you can reopen, re-extract or remove them later."
            action={
              <Button size="sm" variant="primary" icon={UploadCloud} onClick={() => fileRef.current?.click()}>
                Upload a PDF
              </Button>
            }
          />
        ) : (
          <div className="card-body">
            <div className="doc-list">
              {documents.map((doc) => (
                <div key={doc.id} className={`doc-item ${activeDoc?.id === doc.id ? 'active' : ''}`}>
                  <div className="doc-thumb">PDF</div>
                  <div className="doc-meta">
                    <div className="doc-title" title={doc.name}>
                      {doc.name}
                    </div>
                    <div className="doc-sub">
                      {doc.page_count ? `${doc.page_count} pages · ` : ''}
                      {sizeLabel(doc.size)} · added {formatDate(doc.created_at)}
                      {doc.imported_count ? ` · ${doc.imported_count} questions imported` : ''}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Eye}
                      loading={viewerLoading === doc.id}
                      onClick={() => openViewer(doc)}
                    >
                      View
                    </Button>
                    <Button size="sm" variant="outline" icon={ScanLine} onClick={() => extract(doc)}>
                      Extract
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      onClick={() => setConfirm(doc)}
                      aria-label={`Remove ${doc.name}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {stage === 'extracting' ? (
        <Card className="pad">
          <div className="row" style={{ gap: 10 }}>
            <Loader2 size={18} style={{ animation: 'spin .9s linear infinite' }} />
            <b className="small">{progress.message || 'Reading the PDF…'}</b>
          </div>
          <div style={{ marginTop: 12 }}>
            <ProgressBar value={progress.percent} />
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            Text pages are fast. Scanned pages are rendered and read with OCR, which takes longer.
          </p>
        </Card>
      ) : null}

      {stage === 'review' ? (
        <>
          <Card>
            <div className="card-body">
              <div className="row wrap between" style={{ gap: 16 }}>
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <FileText size={16} />
                    <b>{fileInfo?.name}</b>
                  </div>
                  <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
                    <Badge tone="brand">{summary.total} found</Badge>
                    <Badge tone={summary.withAnswer === summary.total ? 'success' : 'warn'}>
                      {summary.withAnswer} with answers
                    </Badge>
                    <Badge tone="neutral">{fileInfo?.pages} pages</Badge>
                    {fileInfo?.ocrPages ? <Badge tone="info">{fileInfo.ocrPages} OCR pages</Badge> : null}
                    {fileInfo?.truncated ? <Badge tone="warn">First 40 pages only</Badge> : null}
                    {duplicateCount ? (
                      <Badge tone="warn" className="dup-badge">
                        <Copy size={11} /> {duplicateCount} already in the bank
                      </Badge>
                    ) : null}
                    <Badge tone="neutral">{selected.length} selected</Badge>
                  </div>
                </div>
                <div className="row wrap">
                  <Button size="sm" variant="ghost" onClick={() => selectAll(true)}>
                    Select all
                  </Button>
                  <Button size="sm" variant="ghost" onClick={selectSafe}>
                    Skip duplicates
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => selectAll(false)}>
                    Clear
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setStage('library')}>
                    Close
                  </Button>
                </div>
              </div>

              <div className="divider" />

              <div className="toolbar" style={{ marginBottom: 0 }}>
                <span className="hint" style={{ marginRight: 4 }}>Apply to every question:</span>
                <select className="select" style={{ width: 'auto' }} value={defaults.subject} onChange={(event) => updateDefault('subject', event.target.value)}>
                  {SUBJECTS.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </select>
                <select className="select" style={{ width: 'auto', maxWidth: 230 }} value={defaults.chapter} onChange={(event) => updateDefault('chapter', event.target.value)}>
                  {chapters.map((chapter) => (
                    <option key={chapter} value={chapter}>
                      {chapter}
                    </option>
                  ))}
                </select>
                <select className="select" style={{ width: 'auto' }} value={defaults.difficulty} onChange={(event) => updateDefault('difficulty', event.target.value)}>
                  {DIFFICULTIES.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
                <Button size="sm" variant="outline" icon={Sparkles} onClick={applyDefaultsToAll}>
                  Apply
                </Button>
              </div>
            </div>
            <div className="card-foot" style={{ justifyContent: 'flex-end' }}>
              <span className="hint grow">
                {selected.length} of {summary.total} selected · duplicates are skipped on import
              </span>
              <Button variant="primary" icon={FilePlus2} loading={importing} onClick={importSelected}>
                Import {selected.length || ''} question{selected.length === 1 ? '' : 's'}
              </Button>
            </div>
          </Card>

          <div className="stack">
            {candidates.map((question, index) => {
              const options =
                question.question_type === 'assertion_reason' ? ASSERTION_OPTIONS : question.options;
              return (
                <Card key={question.id} className={question.include ? '' : 'muted-card'}>
                  <div className="card-body">
                    <div className="row between wrap" style={{ gap: 10, marginBottom: 12 }}>
                      <div className="row wrap" style={{ gap: 8 }}>
                        <label className="checkline">
                          <input
                            type="checkbox"
                            checked={question.include}
                            onChange={(event) => update(question.id, { include: event.target.checked })}
                          />
                          Q{index + 1}
                        </label>
                        <select
                          className="select"
                          style={{ width: 'auto', padding: '6px 30px 6px 10px', fontSize: 12.5 }}
                          value={question.question_type}
                          onChange={(event) => changeType(question, event.target.value)}
                        >
                          {Object.entries(TYPE_LABEL).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <select
                          className="select"
                          style={{ width: 'auto', padding: '6px 30px 6px 10px', fontSize: 12.5 }}
                          value={question.subject}
                          onChange={(event) =>
                            update(question.id, {
                              subject: event.target.value,
                              chapter: CHAPTERS[event.target.value]?.[0] || '',
                            })
                          }
                        >
                          {SUBJECTS.map((subject) => (
                            <option key={subject} value={subject}>
                              {subject}
                            </option>
                          ))}
                        </select>
                        <select
                          className="select"
                          style={{ width: 'auto', padding: '6px 30px 6px 10px', fontSize: 12.5 }}
                          value={question.chapter}
                          onChange={(event) => update(question.id, { chapter: event.target.value })}
                        >
                          {(CHAPTERS[question.subject] || []).map((chapter) => (
                            <option key={chapter} value={chapter}>
                              {chapter}
                            </option>
                          ))}
                        </select>
                        <select
                          className="select"
                          style={{ width: 'auto', padding: '6px 30px 6px 10px', fontSize: 12.5 }}
                          value={question.difficulty}
                          onChange={(event) => update(question.id, { difficulty: event.target.value })}
                        >
                          {DIFFICULTIES.map((level) => (
                            <option key={level} value={level}>
                              {level}
                            </option>
                          ))}
                        </select>
                        <input
                          className="input"
                          type="number"
                          min="0.5"
                          step="0.5"
                          value={question.marks}
                          onChange={(event) => update(question.id, { marks: Number(event.target.value) || 0 })}
                          style={{ width: 68, padding: '6px 8px', fontSize: 12.5 }}
                          title="Marks"
                        />
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        {question.duplicate ? (
                          <Badge tone="warn" className="dup-badge">
                            <Copy size={11} /> Duplicate
                          </Badge>
                        ) : null}
                        {question.warnings.map((warning) => (
                          <Badge key={warning} tone={question.duplicate ? 'neutral' : 'warn'}>
                            {warning}
                          </Badge>
                        ))}
                        {!question.duplicate && question.warnings.length === 0 ? (
                          <Badge tone="success">
                            <CheckCircle2 size={12} /> Clean
                          </Badge>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          onClick={() => setCandidates((prev) => prev.filter((item) => item.id !== question.id))}
                          aria-label="Discard question"
                        />
                      </div>
                    </div>

                    <textarea
                      className="textarea"
                      style={{ minHeight: 78, marginBottom: 12 }}
                      value={question.question_text}
                      onChange={(event) => update(question.id, { question_text: event.target.value })}
                    />

                    {question.question_type === 'numerical' ? (
                      <div className="form-grid" style={{ maxWidth: 420 }}>
                        <div className="field">
                          <label className="label">Correct value</label>
                          <input
                            className="input"
                            type="number"
                            step="any"
                            value={question.correct_value ?? ''}
                            onChange={(event) =>
                              update(question.id, {
                                correct_value: event.target.value === '' ? null : Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div className="field">
                          <label className="label">Tolerance</label>
                          <input
                            className="input"
                            type="number"
                            step="any"
                            min="0"
                            value={question.tolerance ?? 0}
                            onChange={(event) => update(question.id, { tolerance: Number(event.target.value) || 0 })}
                          />
                        </div>
                      </div>
                    ) : question.question_type === 'assertion_reason' ? (
                      <div className="answer-list">
                        {ASSERTION_OPTIONS.map((option) => (
                          <label
                            key={option.id}
                            className={`answer-row ${question.correct_option === option.id ? 'picked' : ''}`}
                          >
                            <input
                              type="radio"
                              name={`answer-${question.id}`}
                              checked={question.correct_option === option.id}
                              onChange={() => update(question.id, { correct_option: option.id })}
                            />
                            <span className="k">{option.id}</span>
                            <span className="grow wrap-anywhere">{option.text}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <div className="option-grid">
                        {options.map((option) => {
                          const isMulti = question.question_type === 'multiple_select';
                          const picked = isMulti
                            ? (question.correct_options || []).includes(option.id)
                            : question.correct_option === option.id;
                          return (
                            <div key={option.id} className={`option-card ${picked ? 'selected' : ''}`}>
                              <div className="option-key">{option.id}</div>
                              <div className="option-body">
                                <input
                                  className="input"
                                  value={option.text}
                                  onChange={(event) => updateOption(question.id, option.id, event.target.value)}
                                  placeholder={`Option ${option.id}`}
                                />
                                <label className="checkline" style={{ fontSize: 12 }}>
                                  <input
                                    type={isMulti ? 'checkbox' : 'radio'}
                                    name={`answer-${question.id}`}
                                    checked={picked}
                                    onChange={() => {
                                      if (!isMulti) {
                                        update(question.id, { correct_option: option.id });
                                        return;
                                      }
                                      const current = question.correct_options || [];
                                      const next = current.includes(option.id)
                                        ? current.filter((key) => key !== option.id)
                                        : [...current, option.id].sort();
                                      update(question.id, { correct_options: next });
                                    }}
                                  />
                                  {isMulti ? 'Correct answer' : 'Correct'}
                                </label>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      ) : null}

      {stage === 'imported' && importResult ? (
        <Card className="pad">
          <div className="row" style={{ gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div className="empty-icon" style={{ marginBottom: 0 }}>
              <CheckCircle2 size={22} />
            </div>
            <div className="grow">
              <h3 style={{ fontSize: 16 }}>Imported into the question bank</h3>
              <p className="hint" style={{ marginTop: 6 }}>
                {importResult.imported} question{importResult.imported === 1 ? '' : 's'} saved as drafts
                {importResult.skipped ? ` · ${importResult.skipped} duplicate${importResult.skipped === 1 ? '' : 's'} skipped` : ''}
                {importResult.unfinished ? ` · ${importResult.unfinished} unfinished left out` : ''}.
              </p>
              <div className="row wrap" style={{ gap: 10, marginTop: 14 }}>
                <Button variant="primary" icon={ArrowRight} onClick={() => navigate('/admin/questions')}>
                  Open question bank
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setStage('library');
                    setCandidates([]);
                    setImportResult(null);
                    setFileInfo(null);
                  }}
                >
                  Extract another PDF
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {viewer
        ? createPortal(
            <div
              className="pdf-overlay"
              onMouseDown={(event) => event.target === event.currentTarget && setViewer(null)}
            >
              <div className="pdf-shell">
                <PdfViewer source={viewer.blob} name={viewer.doc.name} onClose={() => setViewer(null)} />
              </div>
            </div>,
            document.body
          )
        : null}

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Remove this PDF?"
        message={`“${confirm?.name || ''}” will be deleted from your library. Questions already imported stay in the bank.`}
        confirmLabel="Remove PDF"
        onClose={() => setConfirm(null)}
        onConfirm={removeDocument}
        loading={busy}
      />
    </div>
  );
}
