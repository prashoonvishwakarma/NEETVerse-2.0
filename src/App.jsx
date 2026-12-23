import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { LoadingBlock } from './components/ui';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';

import Login from './pages/auth/Login';
import Signup from './pages/auth/Signup';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';

import AdminDashboard from './pages/admin/Dashboard';
import QuestionCreator from './pages/admin/QuestionCreator';
import QuestionBank from './pages/admin/QuestionBank';
import PhotoUpload from './pages/admin/PhotoUpload';
import PdfStudio from './pages/admin/PdfStudio';
import TestBuilder from './pages/admin/TestBuilder';
import Tests from './pages/admin/Tests';
import Students from './pages/admin/Students';
import Results from './pages/admin/Results';
import ResultDetail from './pages/admin/ResultDetail';

import StudentDashboard from './pages/student/StudentDashboard';
import AvailableTests from './pages/student/AvailableTests';
import TestInstructions from './pages/student/TestInstructions';
import TakeTest from './pages/student/TakeTest';
import MyResults from './pages/student/MyResults';

import Settings from './pages/Settings';
import NotFound from './pages/NotFound';

function homeFor(profile) {
  return profile?.role === 'admin' ? '/admin' : '/app';
}

function RootRedirect() {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingBlock label="Opening NEETVerse…" />;
  return <Navigate to={profile ? homeFor(profile) : '/login'} replace />;
}

function PublicOnly({ children }) {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingBlock label="Opening NEETVerse…" />;
  if (profile) return <Navigate to={homeFor(profile)} replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter basename="/NEETVerse-2.0">
      <Routes>
        <Route path="/" element={<RootRedirect />} />

        <Route
          path="/login"
          element={
            <PublicOnly>
              <Login />
            </PublicOnly>
          }
        />
        <Route
          path="/signup"
          element={
            <PublicOnly>
              <Signup />
            </PublicOnly>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <PublicOnly>
              <ForgotPassword />
            </PublicOnly>
          }
        />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Admin workspace */}
        <Route element={<ProtectedRoute role="admin" />}>
          <Route element={<AppLayout />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/questions/new" element={<QuestionCreator />} />
            <Route path="/admin/questions/:id/edit" element={<QuestionCreator />} />
            <Route path="/admin/questions" element={<QuestionBank />} />
            <Route path="/admin/photo-upload" element={<PhotoUpload />} />
            <Route path="/admin/pdf-import" element={<PdfStudio />} />
            <Route path="/admin/tests/new" element={<TestBuilder />} />
            <Route path="/admin/tests/:id/edit" element={<TestBuilder />} />
            <Route path="/admin/tests" element={<Tests />} />
            <Route path="/admin/students" element={<Students />} />
            <Route path="/admin/results" element={<Results />} />
            <Route path="/admin/results/:attemptId" element={<ResultDetail />} />
          </Route>
        </Route>

        {/* Student workspace */}
        <Route element={<ProtectedRoute role="student" />}>
          <Route element={<AppLayout />}>
            <Route path="/app" element={<StudentDashboard />} />
            <Route path="/app/tests" element={<AvailableTests />} />
            <Route path="/app/tests/:testId" element={<TestInstructions />} />
            <Route path="/app/results" element={<MyResults />} />
            <Route path="/app/results/:attemptId" element={<ResultDetail />} />
          </Route>
        </Route>

        {/* Shared authenticated routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/exam/:attemptId" element={<TakeTest />} />
          <Route element={<AppLayout />}>
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
