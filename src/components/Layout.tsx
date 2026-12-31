import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Flame, History, Plus, User, Users, WifiOff, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/pwaContextStore';
import { dataService } from '../services/dataService';
import { Avatar } from './Avatar';

const NAV_ITEMS = [
  { to: '/', label: 'Accueil', icon: Flame, end: true },
  { to: '/history', label: 'Historique', icon: History, end: false },
  { to: '/stats', label: 'Stats', icon: BarChart3, end: false },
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

  return (
    <div className="min-h-dvh flex flex-col bg-zinc-950 text-zinc-100">
      {/* Header Desktop + Mobile */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 group-hover:bg-emerald-500/20 transition-colors">
              <Zap className="h-5 w-5 fill-emerald-400/20" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-zinc-100">
                Rush<span className="text-emerald-400">Défis</span>
              </span>
              {isDemoMode && (
                <span className="ml-2 inline-flex items-center rounded-md bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-300">
                  Démo locale
                </span>
              )}
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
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
                        ? 'bg-zinc-800/90 text-zinc-100'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                  {badge > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[10px] font-bold text-zinc-950">
                      {badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Action */}
          <div className="flex items-center gap-2.5">
            {location.pathname !== '/' && location.pathname !== '/sessions/new' && (
              <button
                type="button"
                onClick={() => navigate('/sessions/new')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 active:scale-[0.98] transition-all cursor-pointer"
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
                  location.pathname === '/' || location.pathname === '/sessions/new'
                    ? 'flex'
                    : 'hidden sm:flex'
                } items-center rounded-full ring-offset-zinc-950 hover:ring-2 hover:ring-zinc-700 transition-all cursor-pointer`}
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
            className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-center text-xs font-medium text-amber-200"
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              {isDemoMode
                ? 'Hors ligne — Mode Démo local toujours opérationnel.'
                : 'Connexion perdue — reconnexion en cours dès le retour du réseau.'}
            </span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md md:hidden safe-pb">
        <div className="grid grid-cols-5 px-2 pt-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => {
            const badge = to === '/friends' ? pendingFriendsCount : 0;
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'
                  }`
                }
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && (
                    <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[9px] font-bold text-zinc-950 ring-2 ring-zinc-950">
                      {badge}
                    </span>
                  )}
                </div>
                <span>{label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
