import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Check,
  Clock,
  Copy,
  Eye,
  Flame,
  Link2,
  Medal,
  QrCode,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { computeGlobalStats } from '../lib/stats';
import { computeCareerAchievements } from '../lib/achievements';
import { queryKeys } from '../lib/queryClient';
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
  const { profile, isGuest } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseProfileTab(searchParams.get('tab'));

  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const userId = profile?.id ?? '';

  const sessionsQuery = useQuery({
    queryKey: queryKeys.mySessions(userId),
    queryFn: () => dataService.listMySessions(userId),
    enabled: Boolean(profile),
  });

  const friendshipsQuery = useQuery({
    queryKey: queryKeys.friendships(userId),
    queryFn: () => dataService.listFriendships(userId),
    enabled: Boolean(profile),
  });

  const bundles = sessionsQuery.data ?? [];
  const friendships = friendshipsQuery.data;
  const loading = sessionsQuery.isLoading;

  const acceptedFriendIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of friendships ?? []) {
      if (f.status === 'accepted' && f.friend?.id) {
        ids.add(f.friend.id);
      }
    }
    return ids;
  }, [friendships]);

  if (!profile) return null;

  const handleSessionsChanged = () => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.mySessions(profile.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.sessionSummaries(profile.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.friendships(profile.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.templates(profile.id) }),
    ]);
  };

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
      <section className="rounded-xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={profile.display_name} src={profile.avatar_url} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  MON PROFIL
                </p>
                {isGuest && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="inline-flex items-center gap-1 rounded-md border border-copper/45 bg-copper-soft px-2 py-0.5 font-mono-num text-[10px] font-semibold text-copper transition-colors hover:border-copper/70 cursor-pointer"
                  >
                    <Link2 className="h-3 w-3 shrink-0" />
                    Session invité · Lier Google
                  </button>
                )}
              </div>
              <h1 className="truncate font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {profile.display_name}
              </h1>
              {profile.email && (
                <p className="truncate text-xs text-ink-secondary">{profile.email}</p>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-xs font-mono-num text-ink transition-colors hover:border-hairline-strong cursor-pointer"
                  title="Copier mon code ami"
                >
                  {profile.friend_code}
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-sage" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-ink-muted" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-hairline-strong hover:text-ink cursor-pointer"
                  aria-label="Afficher mon QR code ami"
                >
                  <QrCode className="h-3.5 w-3.5 text-copper" />
                  QR
                </button>
                <Link
                  to={`/friends/${profile.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-steel/45 hover:text-steel"
                >
                  <Eye className="h-3.5 w-3.5 text-steel" />
                  Aperçu public
                </Link>
              </div>
            </div>
          </div>

          {/* Synthèse carrière rapide */}
          {!loading && (
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs">
                <Flame className="h-3.5 w-3.5 text-sage" />
                <span className="font-mono-num font-bold text-ink">
                  {careerStats.totalSessions}
                </span>
                <span className="text-ink-secondary">
                  session{careerStats.totalSessions > 1 ? 's' : ''}
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs">
                <Clock className="h-3.5 w-3.5 text-steel" />
                <span className="font-mono-num font-bold text-ink">
                  {careerStats.totalHoursPlayed}h
                </span>
                <span className="text-ink-secondary">de rush</span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('trophies')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-copper/45 bg-copper-soft px-3 py-1.5 text-xs transition-colors hover:border-copper/65 cursor-pointer"
              >
                <Medal className="h-3.5 w-3.5 text-copper" />
                <span className="font-mono-num font-bold text-copper">
                  {unlockedCount}/{achievements.length}
                </span>
                <span className="text-ink-secondary">trophées</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Navigation par onglets soulignés */}
      <div
        role="tablist"
        aria-label="Sections du profil"
        className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-hairline"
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
              className={`relative inline-flex items-center gap-1.5 pb-3 pt-1 px-0.5 font-display text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/60 focus-visible:rounded-sm ${
                isActive ? 'text-ink' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-copper' : 'text-ink-muted'}`} />
              <span>{label}</span>
              {badge && (
                <span
                  className={`font-mono-num text-[11px] font-medium ${
                    isActive ? 'text-ink-secondary' : 'text-ink-muted'
                  }`}
                >
                  {badge}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-copper"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Contenu de l'onglet actif */}
      {activeTab === 'settings' ? (
        <ProfileSettingsSection onSessionsChanged={handleSessionsChanged} />
      ) : loading ? (
        <div className="rounded-xl border border-hairline bg-surface p-10 text-center text-sm text-ink-muted">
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
