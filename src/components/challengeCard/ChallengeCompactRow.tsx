import { useRef, useState, type ReactElement } from 'react';
import { Camera, Check, Loader2, Pause, Pencil, Play } from 'lucide-react';
import { formatMinutesSeconds } from '../../lib/format';
import { compressPhoto } from '../../lib/imageCompression';
import { getCurrentPhotoSlot } from '../../lib/stats';
import { ChallengeCard } from '../ChallengeCard';
import { computeChallengeCardMetrics, type ChallengeCardProps } from './types';
import { useChallengeStopwatch } from './useChallengeStopwatch';

export interface ChallengeCompactRowProps extends ChallengeCardProps {
  expanded: boolean;
  onToggleExpand: () => void;
}

export function ChallengeCompactRow(props: ChallengeCompactRowProps): ReactElement {
  const { expanded, onToggleExpand, ...cardProps } = props;

  if (expanded) {
    return <ChallengeCard {...cardProps} onCollapseCompact={onToggleExpand} />;
  }

  return <ChallengeCompactRowCollapsed {...cardProps} onToggleExpand={onToggleExpand} />;
}

interface ChallengeCompactRowCollapsedProps extends ChallengeCardProps {
  onToggleExpand: () => void;
}

function ChallengeCompactRowCollapsed({
  session,
  challenge,
  participants,
  logs,
  currentUserId,
  nowMs,
  disabled,
  manageMode = false,
  onEdit,
  onLog,
  onUndo,
  onToggleExpand,
}: ChallengeCompactRowCollapsedProps): ReactElement {
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const { effectiveTarget, currentVal, pct, isDone } = computeChallengeCardMetrics({
    session,
    challenge,
    participants,
    logs,
    currentUserId,
    nowMs,
  });

  const firstQuickStep = challenge.quick_steps?.find((s) => Number.isFinite(s) && s > 0) ?? 1;
  const currentPhotoSlot =
    challenge.type === 'photo_periodic' ? getCurrentPhotoSlot(session, challenge, nowMs) : 1;
  const isCurrentPhotoSlotFilled =
    challenge.type === 'photo_periodic' &&
    logs.some(
      (l) => !l.deleted_at && l.challenge_id === challenge.id && l.slot_index === currentPhotoSlot,
    );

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

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled) return;
    setBusy(true);
    setPhotoError(null);
    try {
      const compressed = await compressPhoto(file);
      await onLog({
        challenge,
        deltaValue: 1,
        slotIndex: currentPhotoSlot,
        note: `Photo créneau H${currentPhotoSlot}`,
        compressedPhoto: compressed,
      });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erreur lors du traitement de la photo.');
    } finally {
      setBusy(false);
    }
  };

  const compactProgressLabel = (() => {
    if (challenge.type === 'boolean') {
      return isDone ? 'Validé' : 'À faire';
    }
    if (challenge.type === 'timer') {
      if (stopwatch.swRunning || stopwatch.swSeconds > 0) {
        return formatMinutesSeconds(stopwatch.swSeconds);
      }
      return `${formatMinutesSeconds(currentVal)}/${formatMinutesSeconds(effectiveTarget)}`;
    }
    const roundedCurrent = Math.round(currentVal * 10) / 10;
    const roundedTarget = Math.round(effectiveTarget * 10) / 10;
    return `${roundedCurrent}/${roundedTarget}`;
  })();

  const isTimerActive =
    challenge.type === 'timer' && (stopwatch.swRunning || stopwatch.swSeconds > 0);

  return (
    <article
      className={`min-h-14 min-w-0 max-w-full rounded-xl border px-3 py-2 transition-colors ${
        isDone
          ? 'border-sage/35 bg-sage-soft/55'
          : stopwatch.swRunning
            ? 'border-copper/70 bg-surface'
            : 'border-hairline bg-surface hover:border-hairline-strong'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Zone gauche cliquable : déplie la carte complète */}
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={false}
          className="flex min-h-10 min-w-0 flex-1 flex-col justify-center gap-1.5 text-left cursor-pointer"
        >
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              {isDone && (
                <Check
                  className="h-3.5 w-3.5 shrink-0 text-sage stroke-[2.75]"
                  aria-hidden="true"
                />
              )}
              <span className="truncate font-display text-sm font-bold text-ink">
                {challenge.title}
              </span>
            </span>

            <span
              className={`shrink-0 font-mono-num text-xs font-semibold ${
                isTimerActive
                  ? 'inline-flex items-center gap-1 text-copper'
                  : isDone
                    ? 'text-sage'
                    : 'text-ink-secondary'
              }`}
            >
              {stopwatch.swRunning && (
                <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              )}
              {compactProgressLabel}
            </span>
          </div>

          {challenge.type !== 'boolean' && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-surface-elevated">
              <div
                className="h-full rounded-full bg-sage transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </button>

        {/* Zone droite : 1 bouton d'action rapide principal ou statut/édition */}
        <div className="flex shrink-0 items-center gap-1.5">
          {!disabled && !manageMode ? (
            <>
              {challenge.type === 'counter' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    void triggerLog(firstQuickStep);
                  }}
                  aria-label={`Ajouter ${firstQuickStep}${challenge.unit ? ` ${challenge.unit}` : ''} à ${challenge.title}`}
                  className="inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 font-mono-num text-xs font-bold text-ink hover:border-ink/40 hover:bg-surface-hover active:scale-[0.97] disabled:opacity-45 transition-all cursor-pointer"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : `+${firstQuickStep}`}
                </button>
              )}

              {challenge.type === 'timer' &&
                (stopwatch.swRunning ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      stopwatch.handleToggle();
                    }}
                    aria-label={`Mettre en pause le chrono ${challenge.title}`}
                    className="inline-flex min-h-10 min-w-12 items-center justify-center gap-1 rounded-lg border border-copper/45 bg-copper-soft px-2.5 font-mono-num text-xs font-bold text-copper hover:bg-copper/20 transition-colors cursor-pointer"
                  >
                    <span>{formatMinutesSeconds(stopwatch.swSeconds)}</span>
                    <Pause className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ) : stopwatch.swSeconds > 0 ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        void stopwatch.handleSave();
                      }}
                      aria-label={`Valider ${formatMinutesSeconds(stopwatch.swSeconds)} pour ${challenge.title}`}
                      title="Valider le chrono"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-sage px-2 text-canvas hover:opacity-90 disabled:opacity-45 transition-opacity cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4 stroke-[2.5]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        stopwatch.handleToggle();
                      }}
                      aria-label={`Reprendre le chrono ${challenge.title}`}
                      title="Reprendre"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-ink px-2 text-canvas hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      stopwatch.handleToggle();
                    }}
                    aria-label={`Lancer le chrono ${challenge.title}`}
                    className="inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg bg-ink px-2.5 text-canvas hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                  </button>
                ))}

              {challenge.type === 'boolean' && (
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={isDone}
                  aria-label={
                    isDone
                      ? `Annuler la validation de ${challenge.title}`
                      : `Marquer ${challenge.title} comme réussi`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleBooleanToggle();
                  }}
                  className={`inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg px-2.5 transition-all active:scale-[0.97] disabled:opacity-45 cursor-pointer ${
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
                </button>
              )}

              {challenge.type === 'photo_periodic' && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handlePhotoFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={
                      isCurrentPhotoSlotFilled
                        ? `Remplacer la photo H${currentPhotoSlot} pour ${challenge.title}`
                        : `Prendre la photo H${currentPhotoSlot} pour ${challenge.title}`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className={`inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg px-2.5 transition-all active:scale-[0.97] disabled:opacity-45 cursor-pointer ${
                      isCurrentPhotoSlotFilled
                        ? 'border border-sage/35 bg-sage-soft text-sage hover:bg-sage/20'
                        : 'bg-ink text-canvas hover:opacity-90'
                    }`}
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                </>
              )}
            </>
          ) : manageMode && onEdit ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(challenge);
              }}
              aria-label={`Modifier ${challenge.title}`}
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated px-2 text-ink hover:bg-surface-hover cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span
              className={`inline-flex min-h-8 items-center rounded-md px-2 font-mono-num text-[11px] font-semibold ${
                isDone ? 'bg-sage-soft text-sage' : 'bg-surface-elevated text-ink-muted'
              }`}
            >
              {isDone ? 'Fait' : `${pct}%`}
            </span>
          )}
        </div>
      </div>

      {photoError && <p className="mt-1.5 text-[11px] text-coral">{photoError}</p>}
    </article>
  );
}
