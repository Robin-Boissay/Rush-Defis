import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Gamepad2,
  Loader2,
  Pause,
  Pencil,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import { formatChallengeValue } from '../lib/format';
import {
  computeChallengeTargetPace,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getSessionRemainingSeconds,
  getUserContributionForChallenge,
  isPooledPerPersonChallenge,
} from '../lib/stats';
import { AnimatedNumber } from './AnimatedNumber';
import { ChallengeCounterControls } from './challengeCard/ChallengeCounterControls';
import { ChallengePhotoControls } from './challengeCard/ChallengePhotoControls';
import { ChallengeTimerControls } from './challengeCard/ChallengeTimerControls';
import type { ChallengeCardProps, ChallengeContribution } from './challengeCard/types';
import { useChallengeStopwatch } from './challengeCard/useChallengeStopwatch';

const CATEGORY_ICON = {
  sport: Dumbbell,
  gaming: Gamepad2,
  fun: Sparkles,
  other: CheckCircle2,
};

export function ChallengeCard({
  session,
  challenge,
  participants,
  logs,
  currentUserId,
  nowMs,
  disabled,
  manageMode = false,
  canMoveUp = false,
  canMoveDown = false,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onLog,
  onUndo,
}: ChallengeCardProps) {
  const [busy, setBusy] = useState(false);

  const triggerLog = async (delta: number, note?: string | null) => {
    if (disabled || busy || delta <= 0) return;
    setBusy(true);
    try {
      await onLog({ challenge, deltaValue: delta, note });
    } finally {
      setBusy(false);
    }
  };

  const stopwatch = useChallengeStopwatch({
    sessionId: session.id,
    challengeId: challenge.id,
    isTimer: challenge.type === 'timer',
    disabled,
    busy,
    onSaveSeconds: triggerLog,
  });

  // Déterminer le groupe concerné (toute la session en coop, ou l'équipe du joueur en mode équipes)
  const myParticipant = participants.find((p) => p.user_id === currentUserId);
  const scopedParticipants =
    session.mode === 'competitive_teams' && myParticipant?.team_name
      ? participants.filter((p) => p.team_name === myParticipant.team_name)
      : participants;
  const scopedMemberIds =
    session.mode === 'competitive_teams' && myParticipant?.team_name
      ? new Set(scopedParticipants.map((p) => p.user_id))
      : undefined;

  const isPooledPerPerson = isPooledPerPersonChallenge(challenge, session.mode);
  const isSharedGoal = challenge.scope === 'collective' || isPooledPerPerson;
  const effectiveTarget = getEffectiveChallengeTarget(
    challenge,
    session.mode,
    scopedParticipants.length,
  );

  const currentVal =
    session.mode === 'competitive_solo' && challenge.scope === 'individual'
      ? getUserContributionForChallenge(challenge, logs, currentUserId)
      : getChallengePooledValue(challenge, logs, scopedMemberIds);

  const myPersonalVal = getUserContributionForChallenge(challenge, logs, currentUserId);
  const ratio = getCompletionRatio(currentVal, effectiveTarget);
  const pct = Math.round(ratio * 100);
  const isDone = ratio >= 1;

  const remainingSeconds = getSessionRemainingSeconds(session, nowMs);
  const targetPace = computeChallengeTargetPace({
    challenge,
    currentValue: currentVal,
    effectiveTarget,
    remainingSeconds,
    sessionStatus: session.status,
    groupSize: isSharedGoal ? scopedParticipants.length : 1,
  });

  // Contributions par joueur dans le groupe concerné (pour afficher ex: "Toi : 600 · Lucas : 200")
  const contributions: ChallengeContribution[] = scopedParticipants
    .map((p) => ({
      userId: p.user_id,
      name: p.user_id === currentUserId ? 'Toi' : p.profile?.display_name.split(' ')[0] || 'Ami',
      value: getUserContributionForChallenge(challenge, logs, p.user_id),
    }))
    .filter((c) => c.value > 0 || c.userId === currentUserId)
    .sort((a, b) => b.value - a.value);

  // Dernier log actif de l'utilisateur sur ce défi (pour Undo rapide)
  const myLastLog = logs
    .filter((l) => !l.deleted_at && l.challenge_id === challenge.id && l.user_id === currentUserId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

  const CatIcon = CATEGORY_ICON[challenge.category] || CheckCircle2;

  const handleBooleanToggle = async () => {
    if (disabled || busy) return;
    setBusy(true);
    try {
      if (isDone) {
        const anyValLog = logs
          .filter((l) => !l.deleted_at && l.challenge_id === challenge.id && l.delta_value > 0)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
        if (
          anyValLog &&
          (anyValLog.user_id === currentUserId || session.host_id === currentUserId)
        ) {
          await onUndo(anyValLog);
        }
      } else {
        await onLog({ challenge, deltaValue: 1 });
      }
    } finally {
      setBusy(false);
    }
  };

  const hasContributions =
    challenge.type !== 'boolean' &&
    session.mode !== 'competitive_solo' &&
    (myPersonalVal > 0 || contributions.some((c) => c.value > 0));
  const showInlineContributions =
    hasContributions && (challenge.type !== 'counter' || disabled || manageMode);

  return (
    <article
      className={`min-w-0 max-w-full rounded-xl border p-4 transition-colors ${
        isDone
          ? 'border-sage/35 bg-sage-soft/55'
          : stopwatch.swRunning
            ? 'border-copper/70 bg-surface'
            : 'border-hairline bg-surface hover:border-hairline-strong'
      }`}
    >
      {/* Barre de gestion hôte */}
      {manageMode && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-steel/35 bg-steel-soft px-2.5 py-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={() => onMoveUp?.(challenge)}
              title="Monter"
              aria-label={`Monter ${challenge.title}`}
              className="rounded-md p-1.5 text-ink hover:bg-surface-elevated disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={() => onMoveDown?.(challenge)}
              title="Descendre"
              aria-label={`Descendre ${challenge.title}`}
              className="rounded-md p-1.5 text-ink hover:bg-surface-elevated disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <span className="ml-1 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-steel">
              Ordre
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit?.(challenge)}
              className="inline-flex items-center gap-1 rounded-md border border-hairline-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-surface-elevated cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              Modifier
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(challenge)}
              className="inline-flex items-center gap-1 rounded-md border border-coral/35 bg-coral-soft px-2.5 py-1 text-[11px] font-semibold text-coral hover:bg-coral/20 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Supprimer
            </button>
          </div>
        </div>
      )}

      {/* En-tête épuré sans boîte d'icône ni empilement de pilules */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            <span className="inline-flex items-center gap-1 text-ink-secondary">
              {isDone ? (
                <Check className="h-3 w-3 text-sage stroke-[2.75]" />
              ) : (
                <CatIcon className="h-3 w-3 text-ink-muted" />
              )}
              {challenge.scope === 'collective' ? (
                <>
                  <Users className="h-2.5 w-2.5" /> Collectif
                </>
              ) : isPooledPerPerson ? (
                <>
                  <Users className="h-2.5 w-2.5" /> Par pers. ×
                  {Math.max(1, scopedParticipants.length)}
                </>
              ) : (
                <>
                  <User className="h-2.5 w-2.5" /> Perso
                </>
              )}
            </span>

            {session.mode !== 'coop' &&
              challenge.type !== 'photo_periodic' &&
              challenge.points > 0 && <span className="text-copper">· {challenge.points} pts</span>}
          </div>

          <h3 className="mt-1 break-words font-display text-base font-bold leading-snug text-ink">
            {challenge.title}
          </h3>

          {isPooledPerPerson && challenge.type !== 'boolean' && (
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Base {formatChallengeValue(challenge.type, challenge.target_value, challenge.unit)}
              /pers. · Total partagé
            </p>
          )}
        </div>

        {/* Compteur chiffré aligné à droite */}
        <div className="shrink-0 text-right">
          <p className="font-mono-num text-sm font-bold text-ink">
            {challenge.type === 'boolean' ? (
              formatChallengeValue(challenge.type, currentVal, '')
            ) : (
              <AnimatedNumber
                value={currentVal}
                format={(v) => formatChallengeValue(challenge.type, v, '')}
              />
            )}
            {challenge.type !== 'boolean' && (
              <span className="font-normal text-ink-muted">
                {' '}
                / {formatChallengeValue(challenge.type, effectiveTarget, challenge.unit)}
              </span>
            )}
          </p>
          <p
            className={`font-mono-num text-xs font-semibold ${
              isDone ? 'text-sage' : 'text-ink-secondary'
            }`}
          >
            {pct}%
          </p>
        </div>
      </div>

      {/* Barre de progression fine */}
      {challenge.type !== 'boolean' && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
          <div
            className="h-full rounded-full bg-sage transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {/* Rythme cible & répartition inline (repliée dans le tiroir pour les compteurs actifs) */}
      {(targetPace || showInlineContributions) && (
        <div className="mt-2.5 space-y-1.5 text-xs">
          {targetPace && (
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${
                targetPace.status === 'paused'
                  ? 'text-copper'
                  : targetPace.status === 'waiting'
                    ? 'text-steel'
                    : targetPace.isUnderOneHour
                      ? 'text-copper'
                      : 'text-ink-secondary'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {targetPace.status === 'paused' ? (
                  <Pause className="h-3 w-3 shrink-0" />
                ) : targetPace.status === 'waiting' ? (
                  <Clock className="h-3 w-3 shrink-0" />
                ) : (
                  <TrendingUp
                    className={`h-3 w-3 shrink-0 ${
                      targetPace.isUnderOneHour ? 'text-copper' : 'text-sage'
                    }`}
                  />
                )}
                <span>{targetPace.label}</span>
              </span>
              {targetPace.perPersonLabel && (
                <span className="font-mono-num text-[11px] text-ink-muted">
                  · {targetPace.perPersonLabel}
                </span>
              )}
            </div>
          )}

          {showInlineContributions && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
              {contributions.map((c) => (
                <span
                  key={c.userId}
                  className={`inline-flex items-baseline gap-1 ${
                    c.userId === currentUserId ? 'text-ink font-semibold' : ''
                  }`}
                >
                  <span>{c.name}</span>
                  <span className="font-mono-num font-bold">
                    {formatChallengeValue(challenge.type, c.value, '')}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Contrôles tactiles par type (zones >= 44px pour les actions principales) */}
      {!disabled && !manageMode && (
        <div className="mt-3.5 border-t border-hairline pt-3">
          {/* 1. BOOLEAN */}
          {challenge.type === 'boolean' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleBooleanToggle()}
              className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-display text-sm font-bold transition-all active:scale-[0.985] cursor-pointer ${
                isDone
                  ? 'border border-sage/35 bg-sage-soft text-sage hover:bg-sage/20'
                  : 'bg-ink text-canvas hover:opacity-90'
              }`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4 stroke-[2.5]" />
              )}
              {isDone ? 'Défi validé (cliquer pour annuler)' : 'Marquer comme réussi'}
            </button>
          )}

          {/* 2. COUNTER */}
          {challenge.type === 'counter' && (
            <ChallengeCounterControls
              challenge={challenge}
              busy={busy}
              myLastLog={myLastLog}
              hasContributions={hasContributions}
              contributions={contributions}
              currentUserId={currentUserId}
              onTriggerLog={triggerLog}
              onUndo={onUndo}
            />
          )}

          {/* 3. TIMER (Gainage / Chaise) */}
          {challenge.type === 'timer' && (
            <ChallengeTimerControls
              challenge={challenge}
              currentVal={currentVal}
              effectiveTarget={effectiveTarget}
              busy={busy}
              disabled={disabled}
              myLastLog={myLastLog}
              stopwatch={stopwatch}
              onTriggerLog={triggerLog}
              onUndo={onUndo}
            />
          )}

          {/* 4. PHOTO PERIODIC */}
          {challenge.type === 'photo_periodic' && (
            <ChallengePhotoControls
              session={session}
              challenge={challenge}
              logs={logs}
              nowMs={nowMs}
              disabled={disabled}
              busy={busy}
              onBusyChange={setBusy}
              onLog={onLog}
            />
          )}
        </div>
      )}
    </article>
  );
}
