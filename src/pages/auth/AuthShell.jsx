import { Link } from 'react-router-dom';
import { CheckCircle2, GraduationCap, ShieldCheck, Sparkles } from 'lucide-react';
import { isDemoMode } from '../../data/db';

const POINTS = [
  {
    icon: GraduationCap,
    title: 'Questions that match the real paper',
    text: 'MCQ, assertion–reason and numerical items with per-subject chapters, difficulty and marking.',
  },
  {
    icon: Sparkles,
    title: 'A test engine built for exam day',
    text: 'Countdown timer, question palette, mark for review and automatic evaluation.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-based, row-level security',
    text: 'Students see only their own attempts. Admin tools stay behind an admin role.',
  },
];

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth-wrap">
      <aside className="auth-aside">
        <div className="row" style={{ gap: 12 }}>
          <div className="brand-mark">N</div>
          <div>
            <div className="brand-name">NEETVerse</div>
            <div className="brand-sub">Learning platform</div>
          </div>
        </div>

        <div>
          <h2>Everything a NEET batch needs, in one place.</h2>
          <p className="lead">
            Build the question bank once, assemble papers in minutes, and give every aspirant a
            realistic test experience with instant analytics.
          </p>
          <div className="auth-points">
            {POINTS.map((point) => (
              <div className="auth-point" key={point.title}>
                <div className="ico">
                  <point.icon size={16} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text)' }}>{point.title}</div>
                  <div>{point.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="hint" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={14} /> {isDemoMode ? 'Running on the built-in demo store' : 'Connected to your Supabase project'}
        </p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <Link to="/" className="row" style={{ gap: 10, marginBottom: 28 }}>
            <div className="brand-mark" style={{ width: 32, height: 32, borderRadius: 10, fontSize: 15 }}>
              N
            </div>
            <span style={{ fontWeight: 700, fontFamily: 'var(--font-display)' }}>NEETVerse</span>
          </Link>
          <h1>{title}</h1>
          <p className="hint">{subtitle}</p>
          <div style={{ height: 22 }} />
          {children}
          {footer ? <div className="auth-foot">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}
