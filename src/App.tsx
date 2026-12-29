import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { CreateSessionPage } from './pages/CreateSessionPage';
import { SessionPage } from './pages/SessionPage';
import { HistoryPage } from './pages/HistoryPage';
import { StatsPage } from './pages/StatsPage';
import { FriendsPage } from './pages/FriendsPage';
import { ProfilePage } from './pages/ProfilePage';
import { JoinPage } from './pages/JoinPage';
import { useEffect } from 'react';

const PENDING_REDIRECT_KEY = 'rush_defis_pending_redirect';

function AppRoutes() {
  const { profile, loading } = useAuth();
  const location = useLocation();

  // Mémorise un lien d'invitation (/join/RUSH-XXXX) avant la redirection Google OAuth
  useEffect(() => {
    if (!loading && !profile && location.pathname.startsWith('/join/')) {
      sessionStorage.setItem(PENDING_REDIRECT_KEY, location.pathname);
    }
  }, [loading, profile, location.pathname]);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Chargement de RushDéfis...
      </div>
    );
  }

  if (!profile) {
    return <LoginPage />;
  }

  const pendingRedirect = sessionStorage.getItem(PENDING_REDIRECT_KEY);
  if (pendingRedirect) {
    sessionStorage.removeItem(PENDING_REDIRECT_KEY);
    return <Navigate to={pendingRedirect} replace />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/sessions/new" element={<CreateSessionPage />} />
        <Route path="/sessions/:id" element={<SessionPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/friends" element={<FriendsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
