import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatChallengeValue } from '../lib/format';
import { isTimeRaceSession } from '../lib/stats';
import { AnimatedNumber } from './AnimatedNumber';
import { ChallengeCounterControls } from './challengeCard/ChallengeCounterControls';
import { ChallengeDetailsMeta } from './challengeCard/ChallengeDetailsMeta';
import { ChallengePhotoControls } from './challengeCard/ChallengePhotoControls';
import { ChallengeTimerControls } from './challengeCard/ChallengeTimerControls';
import { computeChallengeCardMetrics, type ChallengeCardProps } from './challengeCard/types';
import { useChallengeStopwatch } from './challengeCard/useChallengeStopwatch';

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
  onCollapseCompact,
}: ChallengeCardProps) {
  const [busy, setBusy] = useState(false);
  const [cardDetailsOpen, setCardDetailsOpen] = useState(false);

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

  const {
    scopedParticipants,
    isPooledPerPerson,
    effectiveTarget,
    currentVal,
    pct,
    isDone,
    targetPace,
    showPaceAlert,
    contributions,
    hasContributions,
    myLastLog,
  } = computeChallengeCardMetrics({
    session,
    challenge,
    participants,
    logs,
    currentUserId,
    nowMs,
  });

  const showPoints =
    session.mode !== 'coop' &&
    !isTimeRaceSession(session) &&
    challenge.type !== 'photo_periodic' &&
    challenge.points > 0;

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

  const detailsMetaNode = (
    <ChallengeDetailsMeta
      challenge={challenge}
      isPooledPerPerson={isPooledPerPerson}
      scopedParticipantsCount={scopedParticipants.length}
      targetPace={targetPace}
      showTargetPace={!showPaceAlert}
      hasContributions={hasContributions}
      contributions={contributions}
      currentUserId={currentUserId}
      withTopBorder={!disabled && !manageMode && challenge.type !== 'boolean'}
    />
  );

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

      {/* Bouton discret « Réduire » quand la carte est dépliée depuis la vue compacte */}
      {onCollapseCompact && !manageMode && (
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={onCollapseCompact}
            aria-expanded={true}
            className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
            Réduire
          </button>
        </div>
      )}

      {/* Zone 1 : En-tête ultra-scannable (titre + progression chiffrée alignée à droite) */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            {isDone && (
              <Check
                className="h-4 w-4 shrink-0 self-center text-sage stroke-[2.75]"
                aria-hidden="true"
              />
            )}
            <h3 className="break-words font-display text-base font-bold leading-snug text-ink">
              {challenge.title}
            </h3>
            {showPoints && (
              <span className="shrink-0 font-mono-num text-[11px] font-semibold text-copper">
                · {challenge.points} pts
              </span>
            )}
          </div>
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

      {/* Zone 2 : Barre de progression fine */}
      {challenge.type !== 'boolean' && (
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
          <div
            className="h-full rounded-full bg-sage transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {/* Alerte de rythme conseillé uniquement en cas de retard */}
      {showPaceAlert && targetPace && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-copper">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <TrendingUp className="h-3 w-3 shrink-0" />
            <span>{targetPace.label}</span>
          </span>
          {targetPace.perPersonLabel && (
            <span className="font-mono-num text-[11px] text-ink-muted">
              · {targetPace.perPersonLabel}
            </span>
          )}
        </div>
      )}

      {/* Contrôles tactiles par type (zones >= 44px pour les actions principales) */}
      {!disabled && !manageMode ? (
        <div className="mt-3 border-t border-hairline pt-3">
          {/* 1. BOOLEAN */}
          {challenge.type === 'boolean' && (
            <div className="space-y-2">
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

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setCardDetailsOpen((v) => !v)}
                  aria-expanded={cardDetailsOpen}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    cardDetailsOpen
                      ? 'bg-surface-elevated text-ink'
                      : 'text-ink-muted hover:bg-surface-elevated/60 hover:text-ink-secondary'
                  }`}
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                      cardDetailsOpen ? 'rotate-180 text-copper' : ''
                    }`}
                  />
                  <span>Détails</span>
                </button>
              </div>

              {cardDetailsOpen && (
                <div className="rounded-lg border border-hairline bg-canvas/70 p-2.5">
                  {detailsMetaNode}
                </div>
              )}
            </div>
          )}

          {/* 2. COUNTER */}
          {challenge.type === 'counter' && (
            <ChallengeCounterControls
              challenge={challenge}
              busy={busy}
              myLastLog={myLastLog}
              detailsMeta={detailsMetaNode}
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
              detailsMeta={detailsMetaNode}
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
              myLastLog={myLastLog}
              detailsMeta={detailsMetaNode}
              onBusyChange={setBusy}
              onLog={onLog}
              onUndo={onUndo}
            />
          )}
        </div>
      ) : (
        /* Salle d'attente, session terminée ou mode gestion : tiroir Détails dépliable propre */
        <div className="mt-2.5 space-y-2">
          <button
            type="button"
            onClick={() => setCardDetailsOpen((v) => !v)}
            aria-expanded={cardDetailsOpen}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              cardDetailsOpen
                ? 'bg-surface-elevated text-ink'
                : 'text-ink-muted hover:bg-surface-elevated/60 hover:text-ink-secondary'
            }`}
          >
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                cardDetailsOpen ? 'rotate-180 text-copper' : ''
              }`}
            />
            <span>Détails</span>
          </button>

          {cardDetailsOpen && (
            <div className="rounded-lg border border-hairline bg-canvas/70 p-2.5">
              {detailsMetaNode}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
