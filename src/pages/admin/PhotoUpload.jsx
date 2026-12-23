import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardCopy, ImagePlus, ScanText, UploadCloud, X } from 'lucide-react';
import { db, isDemoMode } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import { MAX_IMAGE_MB, MAX_IMAGES } from '../../lib/constants';
import { formatDate } from '../../lib/utils';
import { Badge, Button, Card, EmptyState, ProgressBar } from '../../components/ui';

export default function PhotoUpload() {
  const toast = useToast();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [images, setImages] = useState([]);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setImages(await db.storage.list());
    } catch (error) {
      toast.error(error.message || 'Could not load uploaded images.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const process = useCallback(
    async (files) => {
      if (!files.length) return;
      const accepted = [];
      const rejected = [];

      files.slice(0, MAX_IMAGES).forEach((file) => {
        if (!file.type.startsWith('image/')) {
          rejected.push(`${file.name} is not an image.`);
          return;
        }
        if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
          rejected.push(`${file.name} is larger than ${MAX_IMAGE_MB} MB.`);
          return;
        }
        accepted.push({ id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 6)}`, file, status: 'pending' });
      });

      rejected.forEach((message) => toast.error(message));
      if (files.length > MAX_IMAGES) toast.info(`Only the first ${MAX_IMAGES} files were queued.`);
      if (!accepted.length) return;

      setQueue(accepted);
      setBusy(true);
      const uploaded = [];
      const errors = [];

      for (const item of accepted) {
        setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading' } : q)));
        try {
          const record = await db.storage.upload(item.file);
          uploaded.push(record);
          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'done' } : q)));
        } catch (error) {
          errors.push(error.message);
          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'error', error: error.message } : q)));
        }
      }

      setBusy(false);
      if (uploaded.length) {
        setImages((prev) => [...uploaded, ...prev]);
        toast.success(`${uploaded.length} image${uploaded.length === 1 ? '' : 's'} uploaded.`);
      }
      if (errors.length) toast.error(errors[0]);
      if (fileRef.current) fileRef.current.value = '';
      setTimeout(() => setQueue([]), 1800);
    },
    [toast]
  );

  const remove = async (record) => {
    setRemoving(record.id);
    try {
      await db.storage.remove(record);
      setImages((prev) => prev.filter((image) => image.id !== record.id));
      toast.success('Image removed.');
    } catch (error) {
      toast.error(error.message || 'Could not remove that image.');
    } finally {
      setRemoving(null);
    }
  };

  const copyUrl = async (record) => {
    try {
      await navigator.clipboard.writeText(record.url);
      toast.success('Image URL copied.');
    } catch {
      toast.error('Your browser blocked clipboard access.');
    }
  };

  const done = queue.filter((item) => item.status === 'done' || item.status === 'error').length;
  const progress = queue.length ? Math.round((done / queue.length) * 100) : 0;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Photo Upload</h1>
          <p className="hint">
            Upload diagrams and figures once, then attach them to any question. Images live in{' '}
            {isDemoMode ? 'this browser (demo mode)' : 'your Supabase Storage bucket'}.
          </p>
        </div>
        <Badge tone="info">
          <ScanText size={12} /> OCR not enabled yet
        </Badge>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card>
          <div className="card-head">
            <h3>Upload images</h3>
            <div className="right">
              <Badge tone="neutral">
                {images.length} / {MAX_IMAGES * 4} stored
              </Badge>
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
                process(Array.from(event.dataTransfer.files || []));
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
              <div style={{ fontWeight: 600 }}>Drop images here or click to browse</div>
              <p className="hint">
                PNG, JPG, WEBP or GIF · up to {MAX_IMAGE_MB} MB each · max {MAX_IMAGES} per batch
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => process(Array.from(e.target.files || []))}
              />
            </div>

            {queue.length ? (
              <div style={{ marginTop: 16 }}>
                <div className="row between" style={{ marginBottom: 8 }}>
                  <span className="small strong">Uploading {done}/{queue.length}</span>
                  <span className="hint mono">{progress}%</span>
                </div>
                <ProgressBar value={progress} />
                <div className="stack-sm" style={{ marginTop: 12 }}>
                  {queue.map((item) => (
                    <div key={item.id} className="row small" style={{ gap: 8 }}>
                      <span className="grow wrap-anywhere">{item.file.name}</span>
                      {item.status === 'uploading' ? <span className="spinner" /> : null}
                      <Badge
                        tone={
                          item.status === 'done'
                            ? 'success'
                            : item.status === 'error'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {item.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="demo-note" style={{ marginTop: 18 }}>
              <b>Ready for OCR:</b> every upload is stored with its public URL and a stable path, so an OCR
              service can be pointed at the same records later. Text recognition is <b>not</b> implemented
              in this build — nothing here extracts question text yet.
            </div>
          </div>
        </Card>

        <Card>
          <div className="card-head">
            <h3>Recently uploaded</h3>
            <div className="right">
              <Button size="sm" variant="ghost" onClick={load} disabled={loading || busy}>
                Refresh
              </Button>
            </div>
          </div>
          <div className="card-body">
            {loading ? (
              <div className="stack-sm">
                <div className="skeleton" style={{ height: 120 }} />
                <div className="skeleton" style={{ height: 120 }} />
              </div>
            ) : images.length === 0 ? (
              <EmptyState
                icon={ImagePlus}
                title="No images yet"
                description="Upload a diagram and it will appear here, ready to attach to a question."
              />
            ) : (
              <div className="stack-sm">
                {images.slice(0, 4).map((image) => (
                  <div key={image.id} className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                    <img
                      src={image.url}
                      alt={image.name}
                      style={{
                        width: 74,
                        height: 56,
                        objectFit: 'cover',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        flex: '0 0 auto',
                      }}
                    />
                    <div className="grow">
                      <div className="small strong wrap-anywhere">{image.name}</div>
                      <div className="hint" style={{ fontSize: 11.5 }}>
                        {(Number(image.size) / 1024).toFixed(0)} KB · {formatDate(image.created_at)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={ArrowRight}
                      onClick={() => navigate(`/admin/questions/new?image=${encodeURIComponent(image.url)}`)}
                      title="Create a question with this image"
                    >
                      Use
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <h3>All images</h3>
          <div className="right">
            <span className="hint">{images.length} stored</span>
          </div>
        </div>
        <div className="card-body">
          {images.length === 0 ? (
            <EmptyState
              icon={ImagePlus}
              title="Your image library is empty"
              description="Images you upload can be attached to questions, reused across papers and deleted at any time."
            />
          ) : (
            <div className="thumbs">
              {images.map((image) => (
                <div className="thumb" key={image.id}>
                  <img src={image.url} alt={image.name} />
                  <button
                    className="thumb-x"
                    onClick={() => remove(image)}
                    disabled={removing === image.id}
                    aria-label={`Remove ${image.name}`}
                    title="Remove image"
                  >
                    {removing === image.id ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <X size={14} />}
                  </button>
                  <div className="meta">
                    <b title={image.name}>{image.name}</b>
                  </div>
                  <div className="row" style={{ padding: '0 8px 8px', gap: 4 }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={ClipboardCopy}
                      onClick={() => copyUrl(image)}
                      title="Copy image URL"
                    >
                      Copy
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/admin/questions/new?image=${encodeURIComponent(image.url)}`)}
                    >
                      Use in question
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
