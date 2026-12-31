import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Eye,
  Flame,
  Lock,
  Medal,
  Pencil,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  Timer,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { FriendProfileOverview, SessionMode, SessionStatus } from '../types';
import type { AchievementTier } from '../lib/achievements';
import { resolveFeaturedHighlights } from '../lib/profileHighlights';
import { formatHumanDuration, formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';
import { FeaturedHighlightsSection } from '../components/FeaturedHighlightsSection';

const TIER_STYLES: Record<
  AchievementTier,
  { label: string; border: string; badge: string; bar: string }
> = {
  bronze: {
    label: 'Bronze',
    border: 'border-amber-700/50 bg-amber-950/20',
    badge: 'bg-amber-700/25 text-amber-300',
    bar: 'bg-amber-500',
  },
  silver: {
    label: 'Argent',
    border: 'border-zinc-500/45 bg-zinc-800/30',
    badge: 'bg-zinc-700/50 text-zinc-200',
    bar: 'bg-zinc-300',
  },
  gold: {
    label: 'Or',
    border: 'border-amber-400/50 bg-amber-500/10',
    badge: 'bg-amber-400/20 text-amber-300',
    bar: 'bg-amber-400',
  },
  diamond: {
    label: 'Diamant',
    border: 'border-sky-400/50 bg-sky-500/10',
    badge: 'bg-sky-400/20 text-sky-300',
    bar: 'bg-sky-400',
  },
};

const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coop',
  competitive_solo: 'Solo',
  competitive_teams: 'Équipes',
};

const STATUS_BADGES: Record<SessionStatus, { label: string; cls: string }> = {
  waiting: { label: 'En attente', cls: 'border-zinc-700 bg-zinc-800/80 text-zinc-300' },
  active: { label: 'En cours', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' },
  paused: { label: 'En pause', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300' },
  completed: { label: 'Terminée', cls: 'border-indigo-500/35 bg-indigo-500/15 text-indigo-300' },
};

export function FriendProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<FriendProfileOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!profile || !userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await dataService.getFriendProfileOverview(profile.id, userId);
      setOverview(data);
    } catch (err) {
      setOverview(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger ce profil ami.',
      );
    } finally {
      setLoading(false);
    }
  }, [profile, userId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleGoBack = () => {
    const historyState = window.history.state as { idx?: number } | null;
    if (historyState && typeof historyState.idx === 'number' && historyState.idx > 0) {
      navigate(-1);
    } else {
      navigate('/friends');
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!profile) return null;

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour
        </button>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-10 flex flex-col items-center justify-center gap-3 text-sm text-zinc-400">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-700 border-t-emerald-400" />
          <span>Chargement du profil...</span>
        </div>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <button
          type="button"
          onClick={() => navigate('/friends')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour aux amis
        </button>

        <div className="rounded-2xl border border-rose-500/30 bg-zinc-900/70 p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-bold text-zinc-100">
              Profil inaccessible
            </h1>
            <p className="text-sm text-zinc-400">
              {error || 'Ce joueur est introuvable ou ne fait pas partie de tes amis acceptés.'}
            </p>
          </div>
          <Link
            to="/friends"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
          >
            <Users className="h-4 w-4" />
            Retour à mes amis
          </Link>
        </div>
      </div>
    );
  }

  const { profile: friend, isSelf, friendshipSince, stats, achievements, headToHead, sharedSessions } =
    overview;
  const firstName = friend.display_name.split(' ')[0];
  const resolvedHighlights = resolveFeaturedHighlights(
    friend.featured_highlights,
    stats,
    achievements,
  );
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const sortedAchievements = [...achievements].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    return b.progressPct - a.progressPct;
  });

  const totalH2hPts = Math.max(1, headToHead.viewerPointsTotal + headToHead.friendPointsTotal);
  const viewerSharePct = Math.round((headToHead.viewerPointsTotal / totalH2hPts) * 100);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Barre supérieure */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour
        </button>

        {isSelf ? (
          <Link
            to="/profile?tab=settings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
          >
            <Pencil className="h-3.5 w-3.5" />
            Personnaliser ma vitrine
          </Link>
        ) : (
          <Link
            to={`/sessions/new?invite=${encodeURIComponent(friend.id)}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
          >
            <Swords className="h-3.5 w-3.5" />
            Défier {firstName}
          </Link>
        )}
      </div>

      {/* Bandeau aperçu public (si soi-même) */}
      {isSelf && (
        <div className="flex items-center gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-200">
          <Eye className="h-4 w-4 shrink-0 text-indigo-300" />
          <span>
            Tu consultes <strong>ton aperçu public</strong> tel que tes amis acceptés le voient.
          </span>
        </div>
      )}

      {/* Carte d'identité */}
      <section className="rounded-2xl border border-zinc-800/90 bg-gradient-to-br from-zinc-900/90 via-zinc-900/60 to-zinc-950 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={friend.display_name} src={friend.avatar_url} size="lg" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-xl sm:text-2xl font-bold text-zinc-100">
                  {friend.display_name}
                </h1>
                {isSelf ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                    <Eye className="h-3 w-3" />
                    Aperçu public
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <UserCheck className="h-3 w-3" />
                    Ami accepté
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <button
                  type="button"
                  onClick={() => void handleCopyCode(friend.friend_code)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono-num text-xs text-emerald-400 hover:border-zinc-700 cursor-pointer"
                  title="Copier le code ami"
                >
                  {friend.friend_code}
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-zinc-500" />
                  )}
                </button>

                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <Calendar className="h-3 w-3" />
                  Membre depuis le {formatShortDate(friend.created_at)}
                </span>

                {friendshipSince && (
                  <span className="text-[11px] text-zinc-500">
                    · Amis depuis le {formatShortDate(friendshipSince)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Vitrine des 3 stats / trophées mis en avant */}
      <FeaturedHighlightsSection
        items={resolvedHighlights.items}
        isDefault={resolvedHighlights.isDefault}
        title={isSelf ? 'Ta vitrine mise en avant' : `Vitrine de ${firstName}`}
        subtitle={
          resolvedHighlights.isDefault
            ? 'Sélection automatique basée sur les meilleures performances.'
            : 'Les 3 statistiques et trophées choisis pour ce profil.'
        }
      />

      {/* Statistiques principales */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-zinc-100">
            Statistiques globales
          </h2>
          <p className="text-xs text-zinc-400">
            Bilan cumulé sur l’ensemble des sessions de {isSelf ? 'ton compte' : firstName}.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            {
              label: 'Sessions',
              value: stats.totalSessions.toLocaleString('fr-FR'),
              icon: Trophy,
              color: 'text-amber-300',
            },
            {
              label: 'Heures de rush',
              value: `${stats.totalHoursPlayed.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}h`,
              icon: Clock,
              color: 'text-indigo-300',
            },
            {
              label: 'Répétitions',
              value: stats.totalReps.toLocaleString('fr-FR'),
              icon: Flame,
              color: 'text-emerald-400',
            },
            {
              label: 'Gainage / Chrono',
              value: formatHumanDuration(stats.totalTimerSeconds),
              icon: Timer,
              color: 'text-sky-300',
            },
            {
              label: 'Complétion moy.',
              value: `${stats.avgCompletionPct}%`,
              icon: Target,
              color: 'text-emerald-300',
            },
            {
              label: 'Titres MVP',
              value: stats.mvpWinsCount.toLocaleString('fr-FR'),
              icon: Crown,
              color: 'text-amber-400',
            },
            {
              label: 'Sessions 100 %',
              value: stats.perfectSessionsCount.toLocaleString('fr-FR'),
              icon: Sparkles,
              color: 'text-violet-300',
            },
            {
              label: 'Photos postées',
              value: stats.totalPhotos.toLocaleString('fr-FR'),
              icon: Camera,
              color: 'text-rose-300',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3.5"
              >
                <Icon className={`h-4 w-4 ${kpi.color}`} />
                <p className="mt-2 font-mono-num text-lg font-bold text-zinc-100">{kpi.value}</p>
                <p className="text-[11px] text-zinc-500">{kpi.label}</p>
              </div>
            );
          })}
        </div>

        {/* Meilleurs exercices / cumuls (canoniques dédoublonnés) */}
        {(() => {
          const exercises =
            stats.totalsByExercise && stats.totalsByExercise.length > 0
              ? stats.totalsByExercise
              : stats.totalsByUnit.map((u) => ({
                  key: u.unit,
                  exerciseId: null,
                  label: u.unit,
                  kind: 'counter' as const,
                  unit: u.unit,
                  total: u.total,
                }));
          if (exercises.length === 0) return null;
          const counterExercises = exercises.filter((e) => e.kind === 'counter').slice(0, 6);
          const timerExercises = exercises.filter((e) => e.kind === 'timer').slice(0, 4);
          const maxCounter = counterExercises[0]?.total || 1;
          const maxTimer = timerExercises[0]?.total || 1;

          return (
            <div className="border-t border-zinc-800/80 pt-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Meilleurs cumuls par exercice
              </p>

              {counterExercises.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {counterExercises.map((item) => {
                    const widthPct = Math.max(8, Math.round((item.total / maxCounter) * 100));
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-zinc-200">{item.label}</span>
                          <span className="shrink-0 font-mono-num font-bold text-emerald-400">
                            {item.total.toLocaleString('fr-FR')}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {timerExercises.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {timerExercises.map((item) => {
                    const widthPct = Math.max(8, Math.round((item.total / maxTimer) * 100));
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-zinc-200">{item.label}</span>
                          <span className="shrink-0 font-mono-num font-bold text-sky-400">
                            {formatHumanDuration(item.total)}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* Trophées & badges de carrière */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
              <Medal className="h-4 w-4 text-amber-400" />
              Trophées & badges
            </h2>
            <p className="text-xs text-zinc-400">
              Progression globale des succès de carrière.
            </p>
          </div>
          <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 font-mono-num text-xs font-bold text-amber-300">
            {unlockedCount} / {achievements.length} débloqués
          </span>
        </div>

        {/* Barre de progression globale des trophées */}
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
            style={{
              width: `${Math.round((unlockedCount / Math.max(1, achievements.length)) * 100)}%`,
            }}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {sortedAchievements.map((ach) => {
            const style = TIER_STYLES[ach.tier];
            return (
              <div
                key={ach.id}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  ach.unlocked ? style.border : 'border-zinc-800/80 bg-zinc-950/60 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {ach.unlocked ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      )}
                      <h3 className="truncate text-sm font-bold text-zinc-100">{ach.title}</h3>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{ach.description}</p>
                  </div>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-mono-num text-zinc-400">{ach.progressLabel}</span>
                    <span
                      className={`font-mono-num font-bold ${
                        ach.unlocked ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    >
                      {ach.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full rounded-full ${ach.unlocked ? 'bg-emerald-400' : style.bar}`}
                      style={{ width: `${ach.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Historique & bilan ensemble (uniquement lorsqu'on consulte un ami) */}
      {!isSelf && (
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
                <Swords className="h-4 w-4 text-emerald-400" />
                Sessions jouées ensemble
              </h2>
              <p className="text-xs text-zinc-400">
                Votre bilan face-à-face et coopératif sur vos sessions communes.
              </p>
            </div>
            {headToHead.sessionsTogether > 0 && (
              <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 font-mono-num text-xs font-bold text-emerald-300">
                {headToHead.sessionsTogether} session{headToHead.sessionsTogether > 1 ? 's' : ''}
              </span>
            )}
          </div>

          {headToHead.sessionsTogether === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/50 p-6 text-center space-y-3">
              <p className="text-sm font-medium text-zinc-300">
                Aucune session commune avec {firstName} pour le moment
              </p>
              <p className="text-xs text-zinc-500">
                Lance un défi chronométré ensemble pour débloquer votre historique et vos duels.
              </p>
              <Link
                to={`/sessions/new?invite=${encodeURIComponent(friend.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
              >
                <Swords className="h-3.5 w-3.5" />
                Lancer une session ensemble
              </Link>
            </div>
          ) : (
            <>
              {/* Résumé face-à-face */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 space-y-3.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5">
                    <p className="font-mono-num text-base sm:text-lg font-bold text-emerald-400">
                      {headToHead.avgCompletionTogether}%
                    </p>
                    <p className="text-[10px] text-zinc-500">Réussite duo</p>
                  </div>
                  <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5">
                    <p className="font-mono-num text-base sm:text-lg font-bold text-zinc-100">
                      {headToHead.viewerLeadCount} – {headToHead.friendLeadCount}
                    </p>
                    <p className="text-[10px] text-zinc-500">Duel score (Toi / {firstName})</p>
                  </div>
                  <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5">
                    <p className="font-mono-num text-base sm:text-lg font-bold text-amber-300">
                      {headToHead.viewerMvpCount} – {headToHead.friendMvpCount}
                    </p>
                    <p className="text-[10px] text-zinc-500">MVP (Toi / {firstName})</p>
                  </div>
                </div>

                {/* Barre comparative points */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-mono-num font-semibold text-emerald-400">
                      Toi : {headToHead.viewerPointsTotal.toLocaleString('fr-FR')} pts (
                      {headToHead.viewerRepsTotal.toLocaleString('fr-FR')} reps)
                    </span>
                    <span className="font-mono-num font-semibold text-indigo-300">
                      {firstName} : {headToHead.friendPointsTotal.toLocaleString('fr-FR')} pts (
                      {headToHead.friendRepsTotal.toLocaleString('fr-FR')} reps)
                    </span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${Math.max(4, Math.min(96, viewerSharePct))}%` }}
                    />
                    <div className="bg-indigo-500 flex-1 transition-all" />
                  </div>
                </div>
              </div>

              {/* Liste des sessions partagées cliquables */}
              <div className="space-y-2.5">
                {sharedSessions.map((item) => {
                  const statusBadge = STATUS_BADGES[item.session.status];
                  const friendWasMvp = item.mvpUserId === friend.id;
                  const viewerWasMvp = item.mvpUserId === profile.id;
                  return (
                    <Link
                      key={item.session.id}
                      to={`/sessions/${item.session.id}`}
                      className="group block rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3.5 hover:border-emerald-500/40 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-sm font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors">
                              {item.session.title}
                            </h3>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                            <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                              {MODE_LABELS[item.session.mode]}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            {formatShortDate(item.playedAt)} · {item.participantCount} participants ·{' '}
                            <strong className="font-mono-num text-emerald-400">
                              {item.overallCompletionPct}%
                            </strong>{' '}
                            complété
                          </p>
                        </div>

                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600 group-hover:text-emerald-400 transition-colors mt-0.5" />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-2.5 text-[11px]">
                        <div className="flex flex-wrap items-center gap-3 font-mono-num">
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            {viewerWasMvp && <Crown className="h-3 w-3 text-amber-400" />}
                            Toi : <strong>{item.viewerPoints} pts</strong>
                            {item.viewerRank ? ` (#${item.viewerRank})` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 text-indigo-300">
                            {friendWasMvp && <Crown className="h-3 w-3 text-amber-400" />}
                            {firstName} : <strong>{item.friendPoints} pts</strong>
                            {item.friendRank ? ` (#${item.friendRank})` : ''}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
