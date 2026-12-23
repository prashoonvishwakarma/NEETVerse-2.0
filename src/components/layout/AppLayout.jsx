import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  FileQuestion,
  FlaskConical,
  FileUp,
  ImagePlus,
  LayoutDashboard,
  LogOut,
  Menu,
  PenSquare,
  Settings as SettingsIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isDemoMode } from '../../data/db';
import { cn } from '../../lib/utils';
import { Avatar, Badge } from '../ui';
import ThemeToggle from './ThemeToggle';

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { section: 'Content' },
  { to: '/admin/questions/new', label: 'Question Creator', icon: PenSquare, exact: true },
  { to: '/admin/questions', label: 'Question Bank', icon: FileQuestion, owner: '/admin/questions' },
  { to: '/admin/photo-upload', label: 'Photo Upload', icon: ImagePlus },
  { to: '/admin/pdf-import', label: 'PDF Studio', icon: FileUp },
  { section: 'Assessments' },
  { to: '/admin/tests/new', label: 'Test Builder', icon: ClipboardList, exact: true },
  { to: '/admin/tests', label: 'Tests', icon: BookOpen, owner: '/admin/tests' },
  { section: 'Insights' },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/results', label: 'Results & Analytics', icon: BarChart3 },
  { section: 'Account' },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

const STUDENT_NAV = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { section: 'Practice' },
  { to: '/app/tests', label: 'Available Tests', icon: BookOpen },
  { to: '/app/results', label: 'My Results', icon: BarChart3 },
  { section: 'Account' },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

const TITLES = {
  '/admin': ['Dashboard', 'A live view of your question bank, tests and students.'],
  '/admin/questions/new': ['Question Creator', 'Build MCQ, multiple-select, assertion–reason and numerical questions.'],
  '/admin/questions': ['Question Bank', 'Search, filter, preview and manage every saved question.'],
  '/admin/photo-upload': ['Photo Upload', 'Attach question images stored in Supabase Storage.'],
  '/admin/pdf-import': ['PDF Studio', 'Upload papers, read them and extract questions.'],
  '/admin/tests/new': ['Test Builder', 'Assemble a paper, set marking and publish it.'],
  '/admin/tests': ['Tests', 'Every test you have built, draft and published.'],
  '/admin/students': ['Students', 'Enrolled aspirants and their performance.'],
  '/admin/results': ['Results & Analytics', 'Every attempt, with scores and subject breakdowns.'],
  '/app': ['Dashboard', 'Your tests, results and subject-wise progress.'],
  '/app/tests': ['Available Tests', 'Published papers you can attempt right now.'],
  '/app/results': ['My Results', 'Scores, accuracy and question-wise review.'],
  '/settings': ['Settings', 'Profile, account, theme and password.'],
};

function resolveTitle(pathname) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/admin/questions/')) return ['Question Creator', 'Build MCQ, multiple-select, assertion–reason and numerical questions.'];
  if (pathname.startsWith('/admin/tests/')) return ['Test Builder', 'Assemble a paper, set marking and publish it.'];
  if (pathname.startsWith('/admin/results/')) return ['Result detail', 'Question-wise review and subject breakdown.'];
  if (pathname.startsWith('/app/results/')) return ['Result detail', 'Question-wise review and subject breakdown.'];
  if (pathname.startsWith('/app/tests/')) return ['Test instructions', 'Read the rules before starting your paper.'];
  return ['NEETVerse', 'NEET preparation, organised.'];
}

function isSectionActive(item, pathname) {
  if (item.end || item.exact) return pathname === item.to;
  if (pathname === item.to) return true;
  if (item.owner === '/admin/questions') {
    return /^\/admin\/questions\/(?!new\/?$)[^/]+\/edit$/.test(pathname);
  }
  if (item.owner === '/admin/tests') {
    return /^\/admin\/tests\/(?!new\/?$)[^/]+\/edit$/.test(pathname);
  }
  return pathname.startsWith(`${item.to}/`);
}

export default function AppLayout() {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const nav = isAdmin ? ADMIN_NAV : STUDENT_NAV;

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const [title, subtitle] = resolveTitle(location.pathname);

  return (
    <div className="shell">
      {open ? <div className="scrim" onClick={() => setOpen(false)} /> : null}

      <aside className={cn('sidebar', open && 'open')}>
        <div className="brand">
          <div className="brand-mark">N</div>
          <div>
            <div className="brand-name">NEETVerse</div>
            <div className="brand-sub">NEET UG 2027</div>
          </div>
          <button
            className="modal-x mobile-only"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
            style={{ marginLeft: 'auto' }}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="nav">
          {nav.map((item, index) =>
            item.section ? (
              <div key={`${item.section}-${index}`} className="nav-label">
                {item.section}
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end || item.exact}
                className={cn('nav-item', isSectionActive(item, location.pathname) && 'active')}
              >
                <item.icon />
                <span>{item.label}</span>
              </NavLink>
            )
          )}
        </nav>

        <div className="sidebar-foot">
          <button className="user-chip" onClick={() => navigate('/settings')} type="button">
            <Avatar name={profile?.full_name} size={34} />
            <div className="user-meta grow">
              <div className="user-name">{profile?.full_name || 'Account'}</div>
              <div className="user-role">{profile?.role || 'signed out'}</div>
            </div>
            <SettingsIcon size={15} className="muted" />
          </button>
          <button
            className="btn btn-ghost btn-block btn-sm"
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
            style={{ marginTop: 8 }}
            type="button"
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn btn-icon btn-ghost mobile-only"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            type="button"
          >
            <Menu size={18} />
          </button>
          <div>
            <div className="page-title">{title}</div>
            <div className="page-sub">{subtitle}</div>
          </div>
          <div className="topbar-actions">
            {isDemoMode ? (
              <Badge tone="warn" className="mono">
                <FlaskConical size={12} /> Demo data
              </Badge>
            ) : (
              <Badge tone="success">
                <i className="dot" /> Supabase
              </Badge>
            )}
            <ThemeToggle />
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
