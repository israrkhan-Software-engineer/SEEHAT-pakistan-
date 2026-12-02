import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import PortalLanding from './pages/PortalLanding';
import RoleLogin from './pages/RoleLogin';
import Dashboard from './pages/Dashboard';

const LoadingScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
    <div className="flex items-center gap-3">
      <div className="w-6 h-6 border-2 border-teal-400 border-t-transparent rounded-full animate-spin"></div>
      <span className="text-sm font-medium">Verifying SEEHAT Pakistan session...</span>
    </div>
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  return isAuthenticated ? children : <Navigate to="/" replace />;
};

const RoleDashboardRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user?.role) return <Navigate to="/" replace />;
  return <Navigate to={`/dashboard/${user.role}`} replace />;
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PortalLanding />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/login/:roleSlug" element={<RoleLogin />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <RoleDashboardRedirect />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/:roleSlug"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
