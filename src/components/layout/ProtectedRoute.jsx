import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { LoadingBlock } from '../ui';

export default function ProtectedRoute({ role }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingBlock label="Checking your session…" />;
  if (!profile) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (role && profile.role !== role) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : '/app'} replace />;
  }

  return <Outlet />;
}
