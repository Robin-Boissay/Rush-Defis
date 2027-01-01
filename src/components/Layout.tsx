import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Flame, History, Plus, User, Users, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/pwaContextStore';
import { dataService } from '../services/dataService';
import { Avatar } from './Avatar';

const NAV_ITEMS = [
  { to: '/', label: 'Accueil', icon: Flame, end: true },
  { to: '/history', label: 'Historique', icon: History, end: false },
  { to: '/friends', label: 'Amis', icon: Users, end: false },
  { to: '/profile', label: 'Profil', icon: User, end: false },
];

export function Layout() {
  const { profile, isDemoMode } = useAuth();
  const { isOnline } = usePwa();
  const navigate = useNavigate();
  const location = useLocation();
  const [pendingFriendsCount, setPendingFriendsCount] = useState(0);

  const refreshPendingFriends = useCallback(async () => {
    if (!profile) {
      setPendingFriendsCount(0);
      return;
    }
    try {
      const list = await dataService.listFriendships(profile.id);
      const incoming = list.filter(
        (f) => f.status === 'pending' && f.addressee_id === profile.id,
      ).length;
      setPendingFriendsCount(incoming);
    } catch {
      // ignorer les erreurs réseau ponctuelles dans la nav
    }
  }, [profile]);

  useEffect(() => {
    void refreshPendingFriends();
  }, [refreshPendingFriends, location.pathname]);

  useEffect(() => {
    const onUpdate = () => void refreshPendingFriends();
    window.addEventListener('rush-defis-demo-update', onUpdate);
    window.addEventListener('rush-defis-friends-update', onUpdate);
    return () => {
      window.removeEventListener('rush-defis-demo-update', onUpdate);
      window.removeEventListener('rush-defis-friends-update', onUpdate);
    };
  }, [refreshPendingFriends]);

  const isHome = location.pathname === '/';

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink overflow-x-clip">
      {/* Header Desktop + Mobile */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 sm:h-16 max-w-5xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/60 rounded-lg"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink font-display text-xs font-extrabold tracking-tighter text-canvas transition-transform group-hover:scale-[1.03]">
              R
            </span>
            <div className="flex items-center gap-2">
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-ink">
                RushDéfis<span className="text-copper">.</span>
              </span>
              {isDemoMode && (
                <span className="inline-flex items-center rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono-num text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
                  Démo
                </span>
              )}
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Navigation principale">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => {
              const badge = to === '/friends' ? pendingFriendsCount : 0;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-surface-elevated text-ink'
                        : 'text-ink-secondary hover:bg-surface hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                  {badge > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-copper px-1 font-mono-num text-[10px] font-bold text-canvas">
                      {badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Action */}
          <div className="flex items-center gap-2.5">
            {location.pathname !== '/' && !location.pathname.startsWith('/sessions/') && (
              <button
                type="button"
                onClick={() => navigate('/sessions/new')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs sm:text-sm font-display font-bold text-canvas hover:bg-white active:scale-[0.98] transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span className="hidden sm:inline">Nouvelle session</span>
                <span className="sm:hidden">Créer</span>
              </button>
            )}
            {profile && (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className={`${
                  location.pathname === '/' || location.pathname.startsWith('/sessions/')
                    ? 'flex'
                    : 'hidden sm:flex'
                } items-center rounded-full ring-offset-canvas hover:ring-2 hover:ring-hairline-strong transition-all cursor-pointer`}
                title={profile.display_name}
                aria-label="Mon profil"
              >
                <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
              </button>
            )}
          </div>
        </div>

        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="border-t border-copper/25 bg-copper-soft px-4 py-1.5 text-center text-xs font-medium text-ink"
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 text-copper shrink-0" />
              {isDemoMode
                ? 'Hors ligne — Mode Démo local toujours opérationnel.'
                : 'Connexion perdue — reconnexion en cours dès le retour du réseau.'}
            </span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={
          isHome
            ? 'mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col px-4 pt-0 pb-[calc(3.625rem+max(0.75rem,env(safe-area-inset-bottom)))] md:pt-5 md:pb-10'
            : 'mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pt-4 sm:pt-5 pb-24 md:pb-10'
        }
      >
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Navigation mobile"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-hairline bg-canvas/95 backdrop-blur-sm md:hidden safe-pb"
      >
        <div className="grid grid-cols-4 px-2 pt-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => {
            const badge = to === '/friends' ? pendingFriendsCount : 0;
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink-secondary'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 h-0.5 w-6 rounded-full bg-copper"
                      />
                    )}
                    <div className="relative">
                      <Icon className="h-5 w-5" />
                      {badge > 0 && (
                        <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-copper px-1 font-mono-num text-[9px] font-bold text-canvas ring-2 ring-canvas">
                          {badge}
                        </span>
                      )}
                    </div>
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
