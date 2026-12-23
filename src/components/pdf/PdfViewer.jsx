import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileWarning,
  Maximize2,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { loadPdfjs } from '../../lib/pdfImport';
import { Badge, Button } from '../ui';

/**
 * Reads a PDF page by page inside the app.
 * Rendered at device pixel ratio so text stays sharp when zoomed.
 */
export default function PdfViewer({ source, name, onClose }) {
  const canvasRef = useRef(null);
  const scrollRef = useRef(null);
  const documentRef = useRef(null);
  const taskRef = useRef(null);
  const renderRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.1);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');

    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        let data = source;
        // A Blob (from IndexedDB or a fetch) has to be turned into bytes first.
        if (source && typeof source === 'object' && typeof source.arrayBuffer === 'function') {
          data = new Uint8Array(await source.arrayBuffer());
        }
        // pdf.js wants a URL string or an explicit { data } object.
        const task = pdfjs.getDocument(typeof data === 'string' ? data : { data });
        taskRef.current = task;
        const document = await task.promise;
        if (!alive) {
          task.destroy().catch(() => {});
          return;
        }
        documentRef.current = document;
        setPageCount(document.numPages);
        setPage(1);
      } catch (err) {
        if (alive) setError(err.message || 'This PDF could not be opened.');
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      if (renderRef.current) {
        try {
          renderRef.current.cancel();
        } catch {
          /* already finished */
        }
      }
      if (taskRef.current) {
        taskRef.current.destroy().catch(() => {});
        taskRef.current = null;
      }
      documentRef.current = null;
    };
  }, [source]);

  const renderPage = useCallback(async () => {
    const document = documentRef.current;
    const canvas = canvasRef.current;
    if (!document || !canvas) return;

    setRendering(true);
    try {
      const pdfPage = await document.getPage(page);
      const viewport = pdfPage.getViewport({ scale });
      const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const context = canvas.getContext('2d');
      if (!context) return;
      if (renderRef.current) {
        try {
          renderRef.current.cancel();
        } catch {
          /* ignore */
        }
      }
      renderRef.current = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      });
      await renderRef.current.promise;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        setError(err.message || 'Could not draw that page.');
      }
    } finally {
      setRendering(false);
    }
  }, [page, scale]);

  useEffect(() => {
    if (!loading && !error) renderPage();
  }, [loading, error, renderPage]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'ArrowRight') setPage((prev) => Math.min(pageCount || prev, prev + 1));
      if (event.key === 'ArrowLeft') setPage((prev) => Math.max(1, prev - 1));
      if (event.key === '+' || event.key === '=') setScale((prev) => Math.min(3, prev + 0.2));
      if (event.key === '-') setScale((prev) => Math.max(0.5, prev - 0.2));
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pageCount, onClose]);

  const fitWidth = async () => {
    const document = documentRef.current;
    const container = scrollRef.current;
    if (!document || !container) return;
    const pdfPage = await document.getPage(page);
    const base = pdfPage.getViewport({ scale: 1 });
    const available = container.clientWidth - 48;
    setScale(Math.max(0.5, Math.min(3, available / base.width)));
  };

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <div className="row" style={{ gap: 8, minWidth: 0 }}>
          <Badge tone="brand">PDF</Badge>
          <span className="pdf-name" title={name}>
            {name || 'Document'}
          </span>
        </div>

        <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
          <Button
            size="sm"
            variant="ghost"
            icon={ChevronLeft}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={page <= 1 || loading}
            aria-label="Previous page"
          />
          <span className="pdf-page mono">
            {page} / {pageCount || '—'}
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={ChevronRight}
            onClick={() => setPage((prev) => Math.min(pageCount, prev + 1))}
            disabled={page >= pageCount || loading}
            aria-label="Next page"
          />
          <div className="pdf-sep" />
          <Button
            size="sm"
            variant="ghost"
            icon={Minus}
            onClick={() => setScale((prev) => Math.max(0.5, prev - 0.2))}
            aria-label="Zoom out"
          />
          <span className="pdf-page mono">{Math.round(scale * 100)}%</span>
          <Button
            size="sm"
            variant="ghost"
            icon={Plus}
            onClick={() => setScale((prev) => Math.min(3, prev + 0.2))}
            aria-label="Zoom in"
          />
          <Button size="sm" variant="ghost" icon={Maximize2} onClick={fitWidth} aria-label="Fit width">
            Fit
          </Button>
          <button className="modal-x" onClick={onClose} aria-label="Close viewer" style={{ marginLeft: 4 }}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="pdf-stage" ref={scrollRef} onClick={(event) => event.stopPropagation()}>
        {loading ? (
          <div className="loading-block">
            <span className="spinner lg" />
            <span className="hint">Opening the PDF…</span>
          </div>
        ) : error ? (
          <div className="empty">
            <div className="empty-icon">
              <FileWarning size={22} />
            </div>
            <h3>This PDF cannot be shown</h3>
            <p className="hint">{error}</p>
          </div>
        ) : (
          <div className="pdf-canvas-wrap">
            <canvas ref={canvasRef} className="pdf-canvas" />
            {rendering ? <span className="pdf-rendering">Rendering…</span> : null}
          </div>
        )}
      </div>
    </div>
  );
}
