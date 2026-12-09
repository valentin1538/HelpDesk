import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import HomeRedirect from './components/auth/HomeRedirect.jsx';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import MyTicketsPage from './pages/MyTicketsPage.jsx';
import NewTicketPage from './pages/NewTicketPage.jsx';
import TicketDetailPage from './pages/TicketDetailPage.jsx';
import TechQueuePage from './pages/TechQueuePage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import AdminUsersPage from './pages/AdminUsersPage.jsx';

// Chargé à la demande : en production, la condition DEV est fausse et la page n'est jamais incluse
const StyleguidePage = import.meta.env.DEV
  ? lazy(() => import('./pages/StyleguidePage.jsx'))
  : null;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<HomeRedirect />} />
          <Route path="tickets" element={<MyTicketsPage />} />
          <Route path="tickets/new" element={<NewTicketPage />} />
          <Route path="tickets/:id" element={<TicketDetailPage />} />
          {/* Guide de style : outil de l'équipe, hors navigation et absent du build de production */}
          {import.meta.env.DEV && (
            <Route
              path="styleguide"
              element={
                <Suspense fallback={null}>
                  <StyleguidePage />
                </Suspense>
              }
            />
          )}
          <Route element={<ProtectedRoute roles={['technician', 'admin']} />}>
            <Route path="queue" element={<TechQueuePage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="admin" element={<AdminDashboardPage />} />
            <Route path="admin/users" element={<AdminUsersPage />} />
          </Route>
        </Route>
      </Route>
      {/* URL inconnue → page 404 (hors garde : visible connecté ou non) */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
