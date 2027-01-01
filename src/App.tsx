import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PwaProvider } from './context/PwaContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { flushPendingOfflineActions, queryClient } from './lib/queryClient';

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

function OfflineSyncManager() {
  const { profile, isDemoMode } = useAuth();

  useEffect(() => {
    const flushIfOnline = () => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void flushPendingOfflineActions();
      }
    };

    if (profile) {
      flushIfOnline();
    }

    window.addEventListener('online', flushIfOnline);
    return () => {
      window.removeEventListener('online', flushIfOnline);
    };
  }, [profile]);

  useEffect(() => {
    if (!isDemoMode) return;
    const handleDemoUpdate = () => {
      void queryClient.invalidateQueries();
    };
    window.addEventListener('rush-defis-demo-update', handleDemoUpdate);
    return () => {
      window.removeEventListener('rush-defis-demo-update', handleDemoUpdate);
    };
  }, [isDemoMode]);

  return null;
}

function PageFallback() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-canvas text-sm text-ink-secondary">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-hairline-strong border-t-copper" />
      <span>Chargement en cours...</span>
    </div>
  );
}

function AppRoutes() {
  const { profile, loading } = useAuth();
  const location = useLocation();

  // Mémorise un lien d'invitation (/join/XXXX) avant la redirection Google OAuth
  useEffect(() => {
    if (!loading && !profile && location.pathname.startsWith('/join/')) {
      sessionStorage.setItem(PENDING_REDIRECT_KEY, location.pathname);
    }
  }, [loading, profile, location.pathname]);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas text-sm text-ink-secondary">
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
          <Route path="/stats" element={<Navigate to="/profile" replace />} />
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
      <QueryClientProvider client={queryClient}>
        <PwaProvider>
          <AuthProvider>
            <OfflineSyncManager />
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </PwaProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
