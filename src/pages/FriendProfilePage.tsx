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
    border: 'border-copper/30 bg-surface-elevated/45',
    badge: 'border border-copper/30 bg-copper-soft/70 text-copper',
    bar: 'bg-copper',
  },
  silver: {
    label: 'Argent',
    border: 'border-hairline-strong bg-surface-elevated/60',
    badge: 'border border-hairline-strong bg-surface-elevated text-ink',
    bar: 'bg-ink-secondary',
  },
  gold: {
    label: 'Or',
    border: 'border-copper/45 bg-copper-soft/80',
    badge: 'border border-copper/45 bg-copper-soft text-copper',
    bar: 'bg-copper',
  },
  diamond: {
    label: 'Diamant',
    border: 'border-steel/45 bg-steel-soft/80',
    badge: 'border border-steel/35 bg-steel-soft text-steel',
    bar: 'bg-steel',
  },
};

const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coop',
  competitive_solo: 'Solo',
  competitive_teams: 'Équipes',
};

const STATUS_BADGES: Record<SessionStatus, { label: string; cls: string }> = {
  waiting: { label: 'En attente', cls: 'border-hairline-strong bg-surface-elevated text-ink-secondary' },
  active: { label: 'En cours', cls: 'border-sage/35 bg-sage-soft text-sage' },
  paused: { label: 'En pause', cls: 'border-copper/35 bg-copper-soft text-copper' },
  completed: { label: 'Terminée', cls: 'border-steel/35 bg-steel-soft text-steel' },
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
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour
        </button>
        <div className="rounded-xl border border-hairline bg-surface p-10 flex flex-col items-center justify-center gap-3 text-sm text-ink-secondary">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-hairline-strong border-t-ink" />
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
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour aux amis
        </button>

        <div className="rounded-xl border border-coral/35 bg-surface p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-coral/35 bg-coral-soft text-coral">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-bold text-ink">
              Profil inaccessible
            </h1>
            <p className="text-sm text-ink-secondary">
              {error || 'Ce joueur est introuvable ou ne fait pas partie de tes amis acceptés.'}
            </p>
          </div>
          <Link
            to="/friends"
            className="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2.5 font-display text-sm font-bold text-canvas transition-colors hover:bg-white"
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour
        </button>

        {isSelf ? (
          <Link
            to="/profile?tab=settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 font-display text-xs font-bold text-ink transition-colors hover:bg-surface-elevated"
          >
            <Pencil className="h-3.5 w-3.5 text-copper" />
            Personnaliser ma vitrine
          </Link>
        ) : (
          <Link
            to={`/sessions/new?invite=${encodeURIComponent(friend.id)}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 font-display text-xs font-bold text-canvas transition-colors hover:bg-white"
          >
            <Swords className="h-3.5 w-3.5" />
            Défier {firstName}
          </Link>
        )}
      </div>

      {/* Bandeau aperçu public (si soi-même) */}
      {isSelf && (
        <div className="flex items-center gap-2.5 rounded-xl border border-steel/35 bg-steel-soft px-3.5 py-2.5 text-xs text-ink">
          <Eye className="h-4 w-4 shrink-0 text-steel" />
          <span>
            Tu consultes <strong>ton aperçu public</strong> tel que tes amis acceptés le voient.
          </span>
        </div>
      )}

      {/* Carte d'identité */}
      <section className="rounded-xl border border-hairline bg-surface p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={friend.display_name} src={friend.avatar_url} size="lg" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
                  {friend.display_name}
                </h1>
                {isSelf ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-steel/35 bg-steel-soft px-2 py-0.5 text-[11px] font-semibold text-steel">
                    <Eye className="h-3 w-3" />
                    Aperçu public
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-sage/35 bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                    <UserCheck className="h-3 w-3" />
                    Ami accepté
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                <button
                  type="button"
                  onClick={() => void handleCopyCode(friend.friend_code)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2.5 py-1 font-mono-num text-xs text-ink transition-colors hover:border-hairline-strong cursor-pointer"
                  title="Copier le code ami"
                >
                  {friend.friend_code}
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-sage" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-ink-muted" />
                  )}
                </button>

                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Calendar className="h-3 w-3" />
                  Membre depuis le {formatShortDate(friend.created_at)}
                </span>

                {friendshipSince && (
                  <span className="text-[11px] text-ink-muted">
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
      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-ink">
            Statistiques globales
          </h2>
          <p className="text-xs text-ink-secondary">
            Bilan cumulé sur l’ensemble des sessions de {isSelf ? 'ton compte' : firstName}.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-4">
          {[
            {
              label: 'Sessions',
              value: stats.totalSessions.toLocaleString('fr-FR'),
              icon: Trophy,
              color: 'text-copper',
            },
            {
              label: 'Heures de rush',
              value: `${stats.totalHoursPlayed.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}h`,
              icon: Clock,
              color: 'text-steel',
            },
            {
              label: 'Répétitions',
              value: stats.totalReps.toLocaleString('fr-FR'),
              icon: Flame,
              color: 'text-sage',
            },
            {
              label: 'Gainage / Chrono',
              value: formatHumanDuration(stats.totalTimerSeconds),
              icon: Timer,
              color: 'text-steel',
            },
            {
              label: 'Complétion moy.',
              value: `${stats.avgCompletionPct}%`,
              icon: Target,
              color: 'text-sage',
            },
            {
              label: 'Titres MVP',
              value: stats.mvpWinsCount.toLocaleString('fr-FR'),
              icon: Crown,
              color: 'text-copper',
            },
            {
              label: 'Sessions 100 %',
              value: stats.perfectSessionsCount.toLocaleString('fr-FR'),
              icon: Sparkles,
              color: 'text-sage',
            },
            {
              label: 'Photos postées',
              value: stats.totalPhotos.toLocaleString('fr-FR'),
              icon: Camera,
              color: 'text-ink-secondary',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="bg-canvas p-3.5">
                <Icon className={`h-4 w-4 ${kpi.color}`} />
                <p className="mt-2 font-mono-num text-lg font-bold text-ink">{kpi.value}</p>
                <p className="text-[11px] text-ink-muted">{kpi.label}</p>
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
            <div className="border-t border-hairline pt-4 space-y-4">
              <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Meilleurs cumuls par exercice
              </p>

              {counterExercises.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {counterExercises.map((item) => {
                    const widthPct = Math.max(8, Math.round((item.total / maxCounter) * 100));
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-ink">{item.label}</span>
                          <span className="shrink-0 font-mono-num font-bold text-sage">
                            {item.total.toLocaleString('fr-FR')}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                          <div
                            className="h-full rounded-full bg-sage"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {timerExercises.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {timerExercises.map((item) => {
                    const widthPct = Math.max(8, Math.round((item.total / maxTimer) * 100));
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-ink">{item.label}</span>
                          <span className="shrink-0 font-mono-num font-bold text-steel">
                            {formatHumanDuration(item.total)}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                          <div
                            className="h-full rounded-full bg-steel"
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
      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <Medal className="h-4 w-4 text-copper" />
              Trophées & badges
            </h2>
            <p className="text-xs text-ink-secondary">
              Progression globale des succès de carrière.
            </p>
          </div>
          <span className="rounded-md border border-copper/45 bg-copper-soft px-2.5 py-1 font-mono-num text-xs font-bold text-copper">
            {unlockedCount} / {achievements.length} débloqués
          </span>
        </div>

        {/* Barre de progression globale des trophées */}
        <div className="h-2 overflow-hidden rounded-full bg-surface-elevated">
          <div
            className="h-full rounded-full bg-copper transition-all"
            style={{
              width: `${Math.round((unlockedCount / Math.max(1, achievements.length)) * 100)}%`,
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {sortedAchievements.map((ach) => {
            const style = TIER_STYLES[ach.tier];
            return (
              <div
                key={ach.id}
                className={`rounded-lg border p-3.5 space-y-2.5 ${
                  ach.unlocked ? style.border : 'border-hairline bg-canvas/55 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {ach.unlocked ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sage" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                      )}
                      <h3 className="truncate text-sm font-bold text-ink">{ach.title}</h3>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">{ach.description}</p>
                  </div>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-mono-num text-ink-secondary">{ach.progressLabel}</span>
                    <span
                      className={`font-mono-num font-bold ${
                        ach.unlocked ? 'text-sage' : 'text-ink-muted'
                      }`}
                    >
                      {ach.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className={`h-full rounded-full ${ach.unlocked ? 'bg-sage' : style.bar}`}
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
        <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <Swords className="h-4 w-4 text-sage" />
                Sessions jouées ensemble
              </h2>
              <p className="text-xs text-ink-secondary">
                Votre bilan face-à-face et coopératif sur vos sessions communes.
              </p>
            </div>
            {headToHead.sessionsTogether > 0 && (
              <span className="rounded-md border border-sage/35 bg-sage-soft px-2.5 py-1 font-mono-num text-xs font-bold text-sage">
                {headToHead.sessionsTogether} session{headToHead.sessionsTogether > 1 ? 's' : ''}
              </span>
            )}
          </div>

          {headToHead.sessionsTogether === 0 ? (
            <div className="rounded-lg border border-dashed border-hairline-strong bg-canvas/50 p-6 text-center space-y-3">
              <p className="text-sm font-medium text-ink">
                Aucune session commune avec {firstName} pour le moment
              </p>
              <p className="text-xs text-ink-muted">
                Lance un défi chronométré ensemble pour débloquer votre historique et vos duels.
              </p>
              <Link
                to={`/sessions/new?invite=${encodeURIComponent(friend.id)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 font-display text-xs font-bold text-canvas transition-colors hover:bg-white"
              >
                <Swords className="h-3.5 w-3.5" />
                Lancer une session ensemble
              </Link>
            </div>
          ) : (
            <>
              {/* Résumé face-à-face */}
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline text-center">
                  <div className="bg-canvas p-3">
                    <p className="font-mono-num text-base sm:text-lg font-bold text-sage">
                      {headToHead.avgCompletionTogether}%
                    </p>
                    <p className="text-[10px] text-ink-muted">Réussite duo</p>
                  </div>
                  <div className="bg-canvas p-3">
                    <p className="font-mono-num text-base sm:text-lg font-bold text-ink">
                      {headToHead.viewerLeadCount} – {headToHead.friendLeadCount}
                    </p>
                    <p className="text-[10px] text-ink-muted">Duel score (Toi / {firstName})</p>
                  </div>
                  <div className="bg-canvas p-3">
                    <p className="font-mono-num text-base sm:text-lg font-bold text-copper">
                      {headToHead.viewerMvpCount} – {headToHead.friendMvpCount}
                    </p>
                    <p className="text-[10px] text-ink-muted">MVP (Toi / {firstName})</p>
                  </div>
                </div>

                {/* Barre comparative points */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-mono-num font-semibold text-sage">
                      Toi : {headToHead.viewerPointsTotal.toLocaleString('fr-FR')} pts (
                      {headToHead.viewerRepsTotal.toLocaleString('fr-FR')} reps)
                    </span>
                    <span className="font-mono-num font-semibold text-steel">
                      {firstName} : {headToHead.friendPointsTotal.toLocaleString('fr-FR')} pts (
                      {headToHead.friendRepsTotal.toLocaleString('fr-FR')} reps)
                    </span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="bg-sage transition-all"
                      style={{ width: `${Math.max(4, Math.min(96, viewerSharePct))}%` }}
                    />
                    <div className="bg-steel flex-1 transition-all" />
                  </div>
                </div>
              </div>

              {/* Liste des sessions partagées cliquables */}
              <div className="divide-y divide-hairline border-t border-hairline">
                {sharedSessions.map((item) => {
                  const statusBadge = STATUS_BADGES[item.session.status];
                  const friendWasMvp = item.mvpUserId === friend.id;
                  const viewerWasMvp = item.mvpUserId === profile.id;
                  return (
                    <Link
                      key={item.session.id}
                      to={`/sessions/${item.session.id}`}
                      className="group block rounded-lg px-2 py-3.5 transition-colors hover:bg-surface-elevated/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate font-display text-sm font-bold text-ink transition-colors group-hover:text-copper">
                              {item.session.title}
                            </h3>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                            <span className="rounded-md bg-surface-elevated px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                              {MODE_LABELS[item.session.mode]}
                            </span>
                          </div>
                          <p className="text-[11px] text-ink-muted">
                            {formatShortDate(item.playedAt)} · {item.participantCount} participants ·{' '}
                            <strong className="font-mono-num text-sage">
                              {item.overallCompletionPct}%
                            </strong>{' '}
                            complété
                          </p>
                        </div>

                        <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink mt-0.5" />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-3 font-mono-num text-[11px]">
                        <span className="inline-flex items-center gap-1 text-sage">
                          {viewerWasMvp && <Crown className="h-3 w-3 text-copper" />}
                          Toi : <strong>{item.viewerPoints} pts</strong>
                          {item.viewerRank ? ` (#${item.viewerRank})` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 text-steel">
                          {friendWasMvp && <Crown className="h-3 w-3 text-copper" />}
                          {firstName} : <strong>{item.friendPoints} pts</strong>
                          {item.friendRank ? ` (#${item.friendRank})` : ''}
                        </span>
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
