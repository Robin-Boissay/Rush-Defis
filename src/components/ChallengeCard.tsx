import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Gamepad2,
  Loader2,
  MessageSquarePlus,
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
  const [showCounterNote, setShowCounterNote] = useState(false);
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
        if (anyValLog && (anyValLog.user_id === currentUserId || session.host_id === currentUserId)) {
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

  return (
    <div
      className={`rounded-2xl border p-4 transition-all ${
        isDone
          ? 'border-emerald-500/40 bg-emerald-950/15'
          : swRunning
            ? 'border-emerald-500/45 bg-zinc-900/80 shadow-lg shadow-emerald-950/30'
            : 'border-zinc-800/90 bg-zinc-900/65 hover:border-zinc-700/90'
      }`}
    >
      {/* Manage mode bar for host */}
      {manageMode && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={() => onMoveUp?.(challenge)}
              title="Monter"
              className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={() => onMoveDown?.(challenge)}
              title="Descendre"
              className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <span className="ml-1 text-[11px] font-medium text-indigo-200">Ordre</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit?.(challenge)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              Modifier
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(challenge)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Supprimer
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              isDone
                ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400'
            }`}
          >
            {isDone ? <Check className="h-4 w-4 stroke-[2.5]" /> : <CatIcon className="h-4 w-4" />}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  challenge.scope === 'collective'
                    ? 'bg-indigo-500/15 text-indigo-300'
                    : isPooledPerPerson
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                {challenge.scope === 'collective' ? (
                  <>
                    <Users className="h-2.5 w-2.5" /> Collectif
                  </>
                ) : isPooledPerPerson ? (
                  <>
                    <Users className="h-2.5 w-2.5" /> Par pers. (×{Math.max(1, scopedParticipants.length)})
                  </>
                ) : (
                  <>
                    <User className="h-2.5 w-2.5" /> Perso
                  </>
                )}
              </span>
              {session.mode !== 'coop' && (
                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold text-amber-300">
                  {challenge.points} pts
                </span>
              )}
            </div>
            <h3 className="mt-1 font-display text-base font-bold text-zinc-100 leading-snug">
              {challenge.title}
            </h3>
            {isPooledPerPerson && challenge.type !== 'boolean' && (
              <p className="text-[11px] text-zinc-500">
                Base {formatChallengeValue(challenge.type, challenge.target_value, challenge.unit)}/pers. · Total à partager
              </p>
            )}
          </div>
        </div>

        {/* Right progress indicator */}
        <div className="text-right shrink-0">
          <p className="font-mono-num text-sm font-bold text-zinc-100">
            {formatChallengeValue(challenge.type, currentVal, '')}
            {challenge.type !== 'boolean' && (
              <span className="text-zinc-500 font-normal">
                {' '}
                / {formatChallengeValue(challenge.type, effectiveTarget, challenge.unit)}
              </span>
            )}
          </p>
          <p className={`font-mono-num text-xs font-semibold ${isDone ? 'text-emerald-400' : 'text-zinc-500'}`}>
            {pct}%
          </p>
        </div>
      </div>

      {/* Progress bar */}
      {challenge.type !== 'boolean' && (
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-800/90">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isDone ? 'bg-emerald-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {/* Target pace hint */}
      {targetPace && (
        <div
          className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] ${
            targetPace.status === 'paused'
              ? 'text-amber-300/90'
              : targetPace.status === 'waiting'
                ? 'text-indigo-300/90'
                : targetPace.isUnderOneHour
                  ? 'text-amber-200/90'
                  : 'text-zinc-400'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {targetPace.status === 'paused' ? (
              <Pause className="h-3 w-3 shrink-0 text-amber-400" />
            ) : targetPace.status === 'waiting' ? (
              <Clock className="h-3 w-3 shrink-0 text-indigo-400" />
            ) : (
              <TrendingUp
                className={`h-3 w-3 shrink-0 ${
                  targetPace.isUnderOneHour ? 'text-amber-400' : 'text-emerald-400/80'
                }`}
              />
            )}
            <span>{targetPace.label}</span>
          </span>
          {targetPace.perPersonLabel && (
            <span className="rounded-md border border-zinc-800 bg-zinc-950/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
              {targetPace.perPersonLabel}
            </span>
          )}
        </div>
      )}

      {/* Répartition par joueur (visible dès qu'on partage l'objectif en groupe/équipe) */}
      {challenge.type !== 'boolean' &&
        session.mode !== 'competitive_solo' &&
        (myPersonalVal > 0 || contributions.some((c) => c.value > 0)) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {contributions.map((c) => (
              <span
                key={c.userId}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono-num ${
                  c.userId === currentUserId
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                    : 'bg-zinc-950 text-zinc-400 border border-zinc-800'
                }`}
              >
                <span className="font-sans font-medium">{c.name}</span>
                <span className="font-bold">{formatChallengeValue(challenge.type, c.value, '')}</span>
              </span>
            ))}
          </div>
        )}

      {/* Controls by Type */}
      {!disabled && !manageMode && (
        <div className="mt-3.5 pt-3 border-t border-zinc-800/70">
          {/* 1. BOOLEAN */}
          {challenge.type === 'boolean' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleBooleanToggle()}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                isDone
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-zinc-100 text-zinc-950 hover:bg-white'
              }`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4 stroke-[2.5]" />
              )}
              {isDone ? 'Défi validé ! (cliquer pour annuler)' : 'Marquer comme réussi'}
            </button>
          )}

          {/* 2. COUNTER */}
          {challenge.type === 'counter' && (
            <div className="space-y-2.5">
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
                      setShowCounterNote(false);
                      void triggerLog(step, noteToSend);
                    }}
                    className="flex-1 min-w-[54px] rounded-xl border border-zinc-700/80 bg-zinc-950 px-3 py-2 font-mono-num text-sm font-bold text-emerald-400 hover:border-emerald-500/50 hover:bg-emerald-500/10 active:scale-95 transition-all cursor-pointer"
                  >
                    +{step}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={customVal}
                  onChange={(e) => setCustomVal(e.target.value)}
                  placeholder="Autre quantité..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono-num text-xs text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCounterNote((v) => !v)}
                  title="Ajouter une note à cette entrée"
                  aria-label="Ajouter une note"
                  aria-pressed={showCounterNote}
                  className={`rounded-xl border p-1.5 transition-colors cursor-pointer shrink-0 ${
                    showCounterNote || counterNote.trim()
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <MessageSquarePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={busy || !Number(customVal)}
                  onClick={() => {
                    const v = Number(customVal);
                    if (v > 0) {
                      const noteToSend = counterNote.trim() || null;
                      setCustomVal('');
                      setCounterNote('');
                      setShowCounterNote(false);
                      void triggerLog(v, noteToSend);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter
                </button>
                {myLastLog && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onUndo(myLastLog)}
                    title={`Annuler +${myLastLog.delta_value}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    -{myLastLog.delta_value}
                  </button>
                )}
              </div>

              {showCounterNote && (
                <input
                  type="text"
                  value={counterNote}
                  onChange={(e) => setCounterNote(e.target.value)}
                  maxLength={120}
                  placeholder="Note rapide (ex : Série de 50 non-stop !)"
                  className="w-full rounded-xl border border-emerald-500/35 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
                />
              )}
            </div>
          )}

          {/* 3. TIMER (Gainage / Chaise) */}
          {challenge.type === 'timer' && (
            <div className="space-y-2.5">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-colors ${
                  beepFlash
                    ? 'border-amber-400/70 bg-amber-500/15'
                    : swRunning
                      ? 'border-emerald-500/40 bg-zinc-950'
                      : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      swRunning ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-600'
                    }`}
                  />
                  <span className="font-mono-num text-2xl font-bold text-zinc-100">
                    {formatMinutesSeconds(swSeconds)}
                  </span>
                  {swRunning && wakeLock.active && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                      title="L’écran reste allumé pendant l’effort"
                    >
                      <Sun className="h-2.5 w-2.5" />
                      Écran actif
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleStopwatchToggle}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      swRunning
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                    }`}
                  >
                    {swRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                    {swRunning ? 'Pause' : swSeconds > 0 ? 'Reprendre' : 'Chrono'}
                  </button>

                  {swSeconds > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStopwatchSave()}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 cursor-pointer"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Valider
                      </button>
                      <button
                        type="button"
                        onClick={handleStopwatchReset}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                        title="Remettre à zéro"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setFocusOpen(true)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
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

              {/* Interval beep selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1 text-zinc-400">
                  <Bell className="h-3 w-3 text-zinc-500" />
                  <span>Bip chrono :</span>
                  <div className="inline-flex items-center gap-1 ml-1">
                    {STOPWATCH_BEEP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleBeepIntervalChange(opt.value)}
                        className={`rounded-md px-2 py-0.5 font-mono-num text-[11px] font-medium border transition-colors cursor-pointer ${
                          swState.intervalBeepSeconds === opt.value
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300'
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
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono-num text-xs text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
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
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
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
                      className={`rounded-lg px-2.5 py-1 font-mono-num text-xs font-semibold border transition-all cursor-pointer ${
                        filled
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : isCurrent
                            ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 animate-pulse'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300'
                      } ${isSelected ? 'ring-2 ring-zinc-300/60' : ''}`}
                    >
                      H{slot} {filled ? '✓' : ''}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={photoNote}
                  onChange={(e) => setPhotoNote(e.target.value)}
                  placeholder={`Légende pour H${selectedSlot} (optionnel)...`}
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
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
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  Photo H{selectedSlot}
                </button>
              </div>
              {photoError && <p className="text-xs text-rose-400">{photoError}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
