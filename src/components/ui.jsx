import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { cn } from '../lib/utils';

export function Button({ variant = 'default', size, icon: Icon, loading, children, className, ...rest }) {
  const map = {
    default: 'btn',
    primary: 'btn btn-primary',
    ghost: 'btn btn-ghost',
    outline: 'btn btn-outline',
    danger: 'btn btn-danger',
  };
  return (
    <button
      className={cn(map[variant] || map.default, size === 'sm' && 'btn-sm', !children && 'btn-icon', className)}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {loading ? <span className="spinner" /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  );
}

export function Card({ className, pad, children, ...rest }) {
  return (
    <div className={cn('card', pad && 'pad', className)} {...rest}>
      {children}
    </div>
  );
}

export function Field({ label, required, error, hint, children, className }) {
  return (
    <div className={cn('field', className)}>
      {label ? (
        <label className="label">
          {label} {required ? <span className="req">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <span className="field-error">{error}</span> : null}
      {hint && !error ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, className }) {
  return <span className={cn('badge', `badge-${tone}`, className)}>{children}</span>;
}

export function DifficultyBadge({ level }) {
  const tone = level === 'easy' ? 'success' : level === 'medium' ? 'warn' : 'danger';
  return <Badge tone={tone}>{level}</Badge>;
}

export function StatusBadge({ status }) {
  const tone = status === 'published' ? 'success' : status === 'draft' ? 'warn' : 'neutral';
  return (
    <Badge tone={tone}>
      <i className="dot" />
      {status === 'in_progress' ? 'In progress' : status === 'submitted' ? 'Submitted' : status}
    </Badge>
  );
}

export function Avatar({ name, size = 36 }) {
  const letters = String(name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size / 2.8,
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(135deg,#6366f1,#3b82f6)',
        color: '#fff',
        fontWeight: 700,
        fontSize: size * 0.36,
        flex: '0 0 auto',
        fontFamily: 'var(--font-display)',
      }}
    >
      {letters || '?'}
    </div>
  );
}

export function Spinner({ large }) {
  return <span className={cn('spinner', large && 'lg')} />;
}

export function LoadingBlock({ label = 'Loading…' }) {
  return (
    <div className="loading-block">
      <Spinner large />
      <span className="hint">{label}</span>
    </div>
  );
}

export function SkeletonRows({ rows = 5, height = 44 }) {
  return (
    <div className="stack-sm" style={{ padding: 16 }}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={24} />
      </div>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cn('search', className)}>
      <Search />
      <input
        className="input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type="search"
      />
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide, closeOnBackdrop = true }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
      role="presentation"
    >
      <div className={cn('modal', wide && 'wide')} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="modal-x" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onClose,
  loading,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <div className="empty-icon" style={{ width: 42, height: 42, borderRadius: 12, marginBottom: 0 }}>
          <AlertTriangle size={20} />
        </div>
        <p className="hint" style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
          {message}
        </p>
      </div>
    </Modal>
  );
}

export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const numbers = useMemo(() => {
    const list = [];
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    const end = Math.min(pages, start + 4);
    for (let i = start; i <= end; i += 1) list.push(i);
    return list;
  }, [page, pages]);

  if (total === 0) return null;

  return (
    <div className="pagination">
      <span className="hint" style={{ marginRight: 'auto' }}>
        Page {page} of {pages} · {total} item{total === 1 ? '' : 's'}
      </span>
      <button className="page-btn" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
        <ChevronLeft size={14} />
      </button>
      {numbers.map((n) => (
        <button
          key={n}
          className={cn('page-btn', n === page && 'active')}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
      <button className="page-btn" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, foot, tone }) {
  return (
    <div className="stat">
      <div className="stat-icon" style={tone ? { background: `${tone}1f`, color: tone } : undefined}>
        <Icon size={19} />
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {foot ? <div className="stat-foot">{foot}</div> : null}
    </div>
  );
}

export function ProgressBar({ value, tone }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="progress">
      <span
        style={{
          width: `${pct}%`,
          ...(tone ? { background: tone } : {}),
        }}
      />
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={value === tab.value}
          className={cn('tab', value === tab.value && 'active')}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined ? ` (${tab.count})` : ''}
        </button>
      ))}
    </div>
  );
}

export function InlineLoader({ label }) {
  return (
    <span className="row hint" style={{ fontSize: 12.5 }}>
      <Loader2 size={14} style={{ animation: 'spin .8s linear infinite' }} />
      {label}
    </span>
  );
}
