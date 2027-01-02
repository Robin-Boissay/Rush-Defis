import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Dumbbell,
  Gamepad2,
  Loader2,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
  Trash2,
  TrendingUp,
  Undo2,
  User,
  Users,
} from 'lucide-react';
import type { Challenge, ProgressLog, Session, SessionParticipant } from '../types';
import { formatChallengeValue, formatMinutesSeconds } from '../lib/format';
import {
  computeChallengeTargetPace,
  getChallengePooledValue,
  getCompletionRatio,
  getCurrentPhotoSlot,
  getEffectiveChallengeTarget,
  getSessionRemainingSeconds,
  getUserContributionForChallenge,
  isPooledPerPersonChallenge,
} from '../lib/stats';
import { compressPhoto, type CompressedImage } from '../lib/imageCompression';
import {
  getCurrentTimestampMs,
  getStopwatchElapsedSeconds,
  loadPersistedStopwatch,
  savePersistedStopwatch,
  STOPWATCH_BEEP_OPTIONS,
  type PersistedStopwatch,
} from '../lib/stopwatch';
import { useWakeLock } from '../lib/wakeLock';
import { playIntervalBeep } from '../lib/alerts';
import { AnimatedNumber } from './AnimatedNumber';
import { StopwatchFocusModal } from './StopwatchFocusModal';

interface ChallengeCardProps {
  session: Session;
  challenge: Challenge;
  participants: SessionParticipant[];
  logs: ProgressLog[];
  currentUserId: string;
  nowMs: number;
  disabled: boolean;
  manageMode?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onEdit?: (challenge: Challenge) => void;
  onDelete?: (challenge: Challenge) => void;
  onMoveUp?: (challenge: Challenge) => void;
  onMoveDown?: (challenge: Challenge) => void;
  onLog: (params: {
    challenge: Challenge;
    deltaValue: number;
    slotIndex?: number | null;
    note?: string | null;
    compressedPhoto?: CompressedImage | null;
  }) => Promise<void>;
  onUndo: (log: ProgressLog) => Promise<void>;
}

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
  const [customVal, setCustomVal] = useState('');
  const [counterDetailsOpen, setCounterDetailsOpen] = useState(false);
  const [counterNote, setCounterNote] = useState('');

  // Persisted stopwatch state for timer challenges (gainage, chaise...)
  const [swState, setSwState] = useState<PersistedStopwatch>(() =>
    challenge.type === 'timer'
      ? loadPersistedStopwatch(session.id, challenge.id)
      : { running: false, baseSeconds: 0, startedAtMs: null, intervalBeepSeconds: 30 },
  );
  const [swTickNowMs, setSwTickNowMs] = useState(() => Date.now());
  const [beepFlash, setBeepFlash] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const lastBeepedStepRef = useRef<number>(
    swState.intervalBeepSeconds > 0
      ? Math.floor(getStopwatchElapsedSeconds(swState, swTickNowMs) / swState.intervalBeepSeconds)
      : 0,
  );

  const swRunning = challenge.type === 'timer' && swState.running;
  const swSeconds =
    challenge.type === 'timer' ? getStopwatchElapsedSeconds(swState, swTickNowMs) : 0;

  // Empêcher la mise en veille de l'écran pendant qu'un chrono tourne
  const wakeLock = useWakeLock(swRunning);

  // Photo upload state
  const [photoNote, setPhotoNote] = useState('');
  const [selectedSlotOverride, setSelectedSlotOverride] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalSlots = Math.max(1, Math.min(100, Math.round(challenge.target_value)));
  const currentPhotoSlot =
    challenge.type === 'photo_periodic' ? getCurrentPhotoSlot(session, challenge, nowMs) : 1;
  const selectedSlot = Math.max(1, Math.min(totalSlots, selectedSlotOverride ?? currentPhotoSlot));

  useEffect(() => {
    if (challenge.type !== 'timer' && swState.running) {
      const stopped: PersistedStopwatch = {
        ...swState,
        running: false,
        baseSeconds: 0,
        startedAtMs: null,
      };
      setSwState(stopped);
      savePersistedStopwatch(session.id, challenge.id, stopped);
    }
  }, [challenge.id, challenge.type, session.id, swState]);

  useEffect(() => {
    if (!swRunning) return;
    const id = setInterval(() => {
      const now = Date.now();
      setSwTickNowMs(now);

      if (swState.intervalBeepSeconds > 0) {
        const elapsed = getStopwatchElapsedSeconds(swState, now);
        const step = Math.floor(elapsed / swState.intervalBeepSeconds);
        if (step > lastBeepedStepRef.current && elapsed > 0) {
          lastBeepedStepRef.current = step;
          playIntervalBeep(elapsed % 60 === 0);
          setBeepFlash(true);
          setTimeout(() => setBeepFlash(false), 600);
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [swRunning, swState]);

  const updateStopwatch = (next: PersistedStopwatch, now = getCurrentTimestampMs()) => {
    setSwState(next);
    setSwTickNowMs(now);
    const elapsed = getStopwatchElapsedSeconds(next, now);
    lastBeepedStepRef.current =
      next.intervalBeepSeconds > 0 ? Math.floor(elapsed / next.intervalBeepSeconds) : 0;
    savePersistedStopwatch(session.id, challenge.id, next);
  };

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
  const contributions = scopedParticipants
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

  const triggerLog = async (delta: number, note?: string | null) => {
    if (disabled || busy || delta <= 0) return;
    setBusy(true);
    try {
      await onLog({ challenge, deltaValue: delta, note });
    } finally {
      setBusy(false);
    }
  };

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

  const handleStopwatchToggle = () => {
    const now = getCurrentTimestampMs();
    if (swState.running) {
      const elapsed = getStopwatchElapsedSeconds(swState, now);
      updateStopwatch(
        {
          ...swState,
          running: false,
          baseSeconds: elapsed,
          startedAtMs: null,
        },
        now,
      );
    } else {
      updateStopwatch(
        {
          ...swState,
          running: true,
          startedAtMs: now,
        },
        now,
      );
    }
  };

  const handleStopwatchReset = () => {
    updateStopwatch({
      ...swState,
      running: false,
      baseSeconds: 0,
      startedAtMs: null,
    });
  };

  const handleStopwatchSave = async () => {
    const now = getCurrentTimestampMs();
    const toSave = getStopwatchElapsedSeconds(swState, now);
    if (toSave <= 0 || disabled || busy) return;
    updateStopwatch(
      {
        ...swState,
        running: false,
        baseSeconds: 0,
        startedAtMs: null,
      },
      now,
    );
    await triggerLog(toSave, `Série chrono ${formatMinutesSeconds(toSave)}`);
  };

  const handleBeepIntervalChange = (intervalBeepSeconds: number) => {
    updateStopwatch({
      ...swState,
      intervalBeepSeconds,
    });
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
        slotIndex: selectedSlot,
        note: photoNote.trim() || `Photo créneau H${selectedSlot}`,
        compressedPhoto: compressed,
      });
      setPhotoNote('');
      setSelectedSlotOverride(null);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erreur lors du traitement de la photo.');
    } finally {
      setBusy(false);
    }
  };

  const filledSlots = new Set(
    logs
      .filter((l) => !l.deleted_at && l.challenge_id === challenge.id && l.slot_index !== null)
      .map((l) => l.slot_index!),
  );

  const isCounterDetailsOpen = counterDetailsOpen || counterNote.trim().length > 0;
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
          : swRunning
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
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from(
                  new Set(challenge.quick_steps?.length ? challenge.quick_steps : [1, 5, 10, 25]),
                ).map((step) => (
                  <button
                    key={step}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const noteToSend = counterNote.trim() || null;
                      setCounterNote('');
                      setCounterDetailsOpen(false);
                      void triggerLog(step, noteToSend);
                    }}
                    className="flex-1 basis-14 min-h-11 rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 py-2 font-mono-num text-sm font-bold text-ink hover:border-ink/40 hover:bg-surface-hover active:scale-[0.97] transition-all cursor-pointer"
                  >
                    +{step}
                  </button>
                ))}
              </div>

              {/* Barre secondaire : tiroir 1-tap + Annuler immédiat */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setCounterDetailsOpen((v) => !v)}
                  aria-expanded={isCounterDetailsOpen}
                  className={`inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    isCounterDetailsOpen
                      ? 'bg-surface-elevated text-ink'
                      : 'text-ink-muted hover:bg-surface-elevated/60 hover:text-ink-secondary'
                  }`}
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                      isCounterDetailsOpen ? 'rotate-180 text-copper' : ''
                    }`}
                  />
                  <span className="truncate">Détails · saisie libre / note</span>
                </button>

                {myLastLog && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onUndo(myLastLog)}
                    title={`Annuler +${myLastLog.delta_value}`}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 font-mono-num text-xs font-semibold text-ink-secondary hover:border-coral/40 hover:text-coral transition-colors cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" />-{myLastLog.delta_value}
                  </button>
                )}
              </div>

              {/* Tiroir dépliable : saisie personnalisée, note et répartition par joueur */}
              {isCounterDetailsOpen && (
                <div className="space-y-2.5 rounded-lg border border-hairline bg-canvas/70 p-2.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={customVal}
                      onChange={(e) => setCustomVal(e.target.value)}
                      placeholder="Quantité personnalisée..."
                      aria-label="Quantité personnalisée"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-3 font-mono-num text-xs text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-ink/45 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy || !Number(customVal)}
                      onClick={() => {
                        const v = Number(customVal);
                        if (v > 0) {
                          const noteToSend = counterNote.trim() || null;
                          setCustomVal('');
                          setCounterNote('');
                          setCounterDetailsOpen(false);
                          void triggerLog(v, noteToSend);
                        }
                      }}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-hover disabled:opacity-35 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter
                    </button>
                  </div>

                  <input
                    type="text"
                    value={counterNote}
                    onChange={(e) => setCounterNote(e.target.value)}
                    maxLength={120}
                    placeholder="Note rapide (ex : Série de 50 non-stop !)"
                    aria-label="Note rapide"
                    className={`h-9 w-full rounded-lg border bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none ${
                      counterNote.trim()
                        ? 'border-copper/50 focus:border-copper'
                        : 'border-hairline focus:border-ink/45'
                    }`}
                  />

                  {hasContributions && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-2 text-[11px] text-ink-muted">
                      <span className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
                        Répartition :
                      </span>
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
            </div>
          )}

          {/* 3. TIMER (Gainage / Chaise) */}
          {challenge.type === 'timer' && (
            <div className="space-y-2.5">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                  beepFlash
                    ? 'border-copper bg-copper-soft'
                    : swRunning
                      ? 'border-copper/50 bg-canvas'
                      : 'border-hairline bg-canvas'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${swRunning ? 'bg-copper' : 'bg-ink-muted'}`}
                  />
                  <span
                    className={`font-mono-num text-2xl font-bold tracking-tight ${
                      swRunning ? 'text-copper' : 'text-ink'
                    }`}
                  >
                    {formatMinutesSeconds(swSeconds)}
                  </span>
                  {swRunning && wakeLock.active && (
                    <span
                      className="inline-flex items-center gap-1 rounded bg-copper-soft px-1.5 py-0.5 text-[10px] font-medium text-copper"
                      title="L’écran reste allumé pendant l’effort"
                    >
                      <Sun className="h-2.5 w-2.5" />
                      Actif
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleStopwatchToggle}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 font-display text-xs font-bold transition-colors cursor-pointer ${
                      swRunning
                        ? 'border border-copper/45 bg-copper-soft text-copper hover:bg-copper/20'
                        : 'bg-ink text-canvas hover:opacity-90'
                    }`}
                  >
                    {swRunning ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    {swRunning ? 'Pause' : swSeconds > 0 ? 'Reprendre' : 'Chrono'}
                  </button>

                  {swSeconds > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStopwatchSave()}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-sage px-3 font-display text-xs font-bold text-canvas hover:opacity-90 cursor-pointer"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Valider
                      </button>
                      <button
                        type="button"
                        onClick={handleStopwatchReset}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-elevated hover:text-ink cursor-pointer"
                        title="Remettre à zéro"
                        aria-label="Remettre à zéro"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setFocusOpen(true)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink cursor-pointer"
                    title="Ouvrir en plein écran (Mode Focus)"
                    aria-label={`Ouvrir le chrono plein écran pour ${challenge.title}`}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <StopwatchFocusModal
                open={focusOpen}
                challengeTitle={challenge.title}
                currentSavedSeconds={currentVal}
                effectiveTargetSeconds={effectiveTarget}
                swSeconds={swSeconds}
                swRunning={swRunning}
                beepFlash={beepFlash}
                intervalBeepSeconds={swState.intervalBeepSeconds}
                wakeLockActive={wakeLock.active}
                busy={busy}
                disabled={disabled}
                onToggle={handleStopwatchToggle}
                onSave={handleStopwatchSave}
                onReset={handleStopwatchReset}
                onBeepIntervalChange={handleBeepIntervalChange}
                onClose={() => setFocusOpen(false)}
              />

              {/* Intervalle bip + ajouts rapides */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5 text-ink-secondary">
                  <Bell className="h-3 w-3 text-ink-muted" />
                  <span>Bip :</span>
                  <div className="inline-flex flex-wrap items-center gap-1">
                    {STOPWATCH_BEEP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleBeepIntervalChange(opt.value)}
                        className={`rounded-md px-2 py-0.5 font-mono-num text-[11px] font-medium border transition-colors cursor-pointer ${
                          swState.intervalBeepSeconds === opt.value
                            ? 'border-copper/45 bg-copper-soft text-copper'
                            : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  {[30, 60, 120].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={busy}
                      onClick={() => void triggerLog(sec)}
                      className="h-8 rounded-md border border-hairline bg-canvas px-2.5 font-mono-num text-xs font-semibold text-ink-secondary hover:border-hairline-strong hover:text-ink cursor-pointer"
                    >
                      +{sec < 60 ? `${sec}s` : `${sec / 60}m`}
                    </button>
                  ))}
                </div>
                {myLastLog && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onUndo(myLastLog)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-xs text-ink-secondary hover:border-coral/40 hover:text-coral cursor-pointer"
                  >
                    <Undo2 className="h-3 w-3" />
                    Annuler ({formatMinutesSeconds(myLastLog.delta_value)})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 4. PHOTO PERIODIC */}
          {challenge.type === 'photo_periodic' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: totalSlots }, (_, idx) => {
                  const slot = idx + 1;
                  const filled = filledSlots.has(slot);
                  const isCurrent = slot === currentPhotoSlot && session.status === 'active';
                  const isSelected = slot === selectedSlot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedSlotOverride(slot)}
                      className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-semibold border transition-colors cursor-pointer ${
                        filled
                          ? 'border-sage/35 bg-sage-soft text-sage'
                          : isCurrent
                            ? 'border-copper/55 bg-copper-soft text-copper'
                            : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                      } ${isSelected ? 'ring-1 ring-ink' : ''}`}
                    >
                      H{slot} {filled ? '✓' : ''}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <textarea
                  rows={2}
                  maxLength={160}
                  value={photoNote}
                  onChange={(e) => setPhotoNote(e.target.value)}
                  placeholder={`Légende pour H${selectedSlot} (optionnel)...`}
                  aria-label={`Légende pour H${selectedSlot} (optionnel)`}
                  className="w-full min-h-[52px] resize-none rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm sm:text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none sm:flex-1"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-11 sm:h-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-ink px-4 font-display text-xs font-bold text-canvas hover:opacity-90 disabled:opacity-45 cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  Photo H{selectedSlot}
                </button>
              </div>
              {photoError && <p className="text-xs text-coral">{photoError}</p>}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
