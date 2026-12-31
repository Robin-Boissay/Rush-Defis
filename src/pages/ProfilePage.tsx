import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Check,
  Clock,
  Copy,
  Eye,
  Flame,
  Medal,
  QrCode,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionBundle } from '../types';
import { computeGlobalStats } from '../lib/stats';
import { computeCareerAchievements } from '../lib/achievements';
import { Avatar } from '../components/Avatar';
import { FriendCodeModal } from '../components/FriendCodeModal';
import { ProfileStatsSection } from '../components/ProfileStatsSection';
import { ProfileTrophiesSection } from '../components/ProfileTrophiesSection';
import { ProfileSettingsSection } from '../components/ProfileSettingsSection';

type ProfileTab = 'stats' | 'trophies' | 'settings';

function parseProfileTab(raw: string | null): ProfileTab {
  if (raw === 'trophies' || raw === 'settings') return raw;
  return 'stats';
}

export function ProfilePage() {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseProfileTab(searchParams.get('tab'));

  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [acceptedFriendIds, setAcceptedFriendIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const loadSessions = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [list, friendships] = await Promise.all([
        dataService.listMySessions(profile.id),
        dataService.listFriendships(profile.id).catch(() => []),
      ]);
      setBundles(list);
      const ids = new Set<string>();
      for (const f of friendships) {
        if (f.status === 'accepted' && f.friend?.id) {
          ids.add(f.friend.id);
        }
      }
      setAcceptedFriendIds(ids);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  if (!profile) return null;

  const setActiveTab = (tab: ProfileTab) => {
    if (tab === 'stats') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.friend_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const careerStats = computeGlobalStats(profile.id, bundles);
  // Les trophées de carrière portent toujours sur l'ensemble des sessions du joueur
  const achievements = computeCareerAchievements(profile.id, bundles);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const tabs: { key: ProfileTab; label: string; icon: typeof BarChart3; badge?: string }[] = [
    { key: 'stats', label: 'Statistiques', icon: BarChart3 },
    {
      key: 'trophies',
      label: 'Trophées',
      icon: Medal,
      badge: `${unlockedCount}/${achievements.length}`,
    },
    { key: 'settings', label: 'Paramètres', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Profil */}
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={profile.display_name} src={profile.avatar_url} size="lg" />
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-bold tracking-tight text-zinc-100">
                {profile.display_name}
              </h1>
              {profile.email && (
                <p className="truncate text-xs text-zinc-400">{profile.email}</p>
              )}

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-xs font-mono-num text-emerald-400 hover:border-zinc-700 transition-colors cursor-pointer"
                  title="Copier mon code ami"
                >
                  {profile.friend_code}
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-zinc-500" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors cursor-pointer"
                  aria-label="Afficher mon QR code ami"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-400" />
                  QR
                </button>
                <Link
                  to={`/friends/${profile.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-indigo-500/40 hover:text-indigo-300 transition-colors"
                >
                  <Eye className="h-3.5 w-3.5 text-indigo-400" />
                  Aperçu public
                </Link>
              </div>
            </div>
          </div>

          {/* Synthèse carrière rapide */}
          {!loading && (
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 px-3 py-1.5 text-xs">
                <Flame className="h-3.5 w-3.5 text-emerald-400" />
                <span className="font-mono-num font-bold text-zinc-100">
                  {careerStats.totalSessions}
                </span>
                <span className="text-zinc-400">
                  session{careerStats.totalSessions > 1 ? 's' : ''}
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 px-3 py-1.5 text-xs">
                <Clock className="h-3.5 w-3.5 text-indigo-300" />
                <span className="font-mono-num font-bold text-zinc-100">
                  {careerStats.totalHoursPlayed}h
                </span>
                <span className="text-zinc-400">de rush</span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('trophies')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs hover:bg-amber-500/15 transition-colors cursor-pointer"
              >
                <Medal className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-mono-num font-bold text-amber-300">
                  {unlockedCount}/{achievements.length}
                </span>
                <span className="text-amber-200/80">trophées</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Navigation par onglets internes */}
      <div
        role="tablist"
        aria-label="Sections du profil"
        className="grid grid-cols-3 gap-1.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-1.5"
      >
        {tabs.map(({ key, label, icon: Icon, badge }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(key)}
              className={`inline-flex min-w-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[11px] font-semibold transition-all cursor-pointer sm:gap-1.5 sm:px-3 sm:text-sm ${
                isActive
                  ? 'bg-zinc-100 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">{label}</span>
              {badge && (
                <span
                  className={`hidden rounded-md px-1.5 py-0.5 font-mono-num text-[10px] sm:inline-block ${
                    isActive ? 'bg-zinc-950/15 text-zinc-900' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Contenu de l'onglet actif */}
      {activeTab === 'settings' ? (
        <ProfileSettingsSection onSessionsChanged={() => void loadSessions()} />
      ) : loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
          Calcul de tes statistiques...
        </div>
      ) : activeTab === 'trophies' ? (
        <ProfileTrophiesSection achievements={achievements} />
      ) : (
        <ProfileStatsSection
          userId={profile.id}
          bundles={bundles}
          achievements={achievements}
          acceptedFriendIds={acceptedFriendIds}
          onOpenTrophies={() => setActiveTab('trophies')}
        />
      )}

      <FriendCodeModal
        open={qrOpen}
        displayName={profile.display_name}
        friendCode={profile.friend_code}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}
