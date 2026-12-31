import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PwaProvider } from './context/PwaContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const CreateSessionPage = lazy(() =>
  import('./pages/CreateSessionPage').then((m) => ({ default: m.CreateSessionPage })),
);
const SessionPage = lazy(() =>
  import('./pages/SessionPage').then((m) => ({ default: m.SessionPage })),
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage })),
);
const StatsPage = lazy(() => import('./pages/StatsPage').then((m) => ({ default: m.StatsPage })));
const FriendsPage = lazy(() =>
  import('./pages/FriendsPage').then((m) => ({ default: m.FriendsPage })),
);
const FriendProfilePage = lazy(() =>
  import('./pages/FriendProfilePage').then((m) => ({ default: m.FriendProfilePage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const JoinPage = lazy(() => import('./pages/JoinPage').then((m) => ({ default: m.JoinPage })));

const PENDING_REDIRECT_KEY = 'rush_defis_pending_redirect';

function PageFallback() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-zinc-950 text-sm text-zinc-400">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-700 border-t-emerald-400" />
      <span>Chargement en cours...</span>
    </div>
  );
}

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
    return (
      <Suspense fallback={<PageFallback />}>
        <LoginPage />
      </Suspense>
    );
  }

  const pendingRedirect = sessionStorage.getItem(PENDING_REDIRECT_KEY);
  if (pendingRedirect) {
    sessionStorage.removeItem(PENDING_REDIRECT_KEY);
    return <Navigate to={pendingRedirect} replace />;
  }

  return (
    <Suspense fallback={<PageFallback />}>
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
          <Route path="/friends/:userId" element={<FriendProfilePage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <PwaProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </PwaProvider>
    </ErrorBoundary>
  );
}

export default App;
