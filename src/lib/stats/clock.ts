import type { Challenge, ProgressLog, Session, SessionBundle } from '../../types';

/** Retourne vrai pour une session Compétitif Solo classée au chrono (course). */
export function isTimeRaceSession(
  session: Pick<Session, 'mode' | 'ranking_rule'>,
): boolean {
  return session.mode === 'competitive_solo' && session.ranking_rule === 'time';
}

/** Retourne vrai si la session a une durée / limite de temps configurée (> 0). */
export function hasSessionTimeLimit(session: Pick<Session, 'duration_seconds'>): boolean {
  return session.duration_seconds > 0;
}

function clampToDuration(session: Pick<Session, 'duration_seconds'>, rawSeconds: number): number {
  const safeRaw = Math.max(0, rawSeconds);
  return session.duration_seconds > 0 ? Math.min(session.duration_seconds, safeRaw) : safeRaw;
}

/** Retourne vrai uniquement si la session a été lancée et n'est pas encore clôturée. */
export function canLogProgressForSession(session: Pick<Session, 'status'>): boolean {
  return session.status === 'active' || session.status === 'paused';
}

export function getSessionElapsedSeconds(session: Session, nowMs = Date.now()): number {
  if (session.status === 'waiting') return 0;
  if (session.status === 'completed') {
    if (session.started_at && session.ended_at) {
      const running = Math.max(
        0,
        Math.floor((new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()) / 1000),
      );
      return clampToDuration(session, session.elapsed_seconds_before_pause + running);
    }
    if (session.ended_at) {
      return clampToDuration(session, Math.max(0, session.elapsed_seconds_before_pause));
    }
    return clampToDuration(
      session,
      session.elapsed_seconds_before_pause || session.duration_seconds,
    );
  }
  if (session.status === 'paused') {
    return clampToDuration(session, session.elapsed_seconds_before_pause);
  }
  if (!session.started_at) return clampToDuration(session, session.elapsed_seconds_before_pause);
  const running = Math.max(0, Math.floor((nowMs - new Date(session.started_at).getTime()) / 1000));
  return clampToDuration(session, session.elapsed_seconds_before_pause + running);
}

export function getSessionRemainingSeconds(session: Session, nowMs = Date.now()): number {
  if (session.duration_seconds <= 0) return 0;
  return Math.max(0, session.duration_seconds - getSessionElapsedSeconds(session, nowMs));
}

export function getCurrentPhotoSlot(session: Session, challenge: Challenge, nowMs = Date.now()): number {
  const intervalMin = challenge.interval_minutes || 60;
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const totalSlots = Math.max(1, Math.round(challenge.target_value));
  if (session.status === 'waiting') return 1;
  return Math.min(totalSlots, Math.floor(elapsed / (intervalMin * 60)) + 1);
}

export interface NextPhotoSlotCountdown {
  challenge: Challenge;
  currentSlot: number;
  nextSlot: number | null;
  currentSlotFilled: boolean;
  secondsUntilNextSlot: number | null;
  allSlotsFilled: boolean;
}

/**
 * Calcule l'état du créneau photo courant et le temps restant avant le prochain créneau
 * (en ignorant toujours les logs soft-deleted).
 */
export function getNextPhotoSlotCountdown(
  session: Session,
  challenge: Challenge,
  logs: ProgressLog[],
  nowMs = Date.now(),
): NextPhotoSlotCountdown | null {
  if (challenge.type !== 'photo_periodic') return null;

  const totalSlots = Math.max(1, Math.round(challenge.target_value));
  const intervalSeconds = Math.max(60, (challenge.interval_minutes || 60) * 60);
  const currentSlot = getCurrentPhotoSlot(session, challenge, nowMs);
  const activeChallengeLogs = logs.filter((l) => !l.deleted_at && l.challenge_id === challenge.id);
  const filledSlots = new Set(
    activeChallengeLogs
      .map((l) => l.slot_index)
      .filter((s): s is number => typeof s === 'number' && s >= 1 && s <= totalSlots),
  );

  const allSlotsFilled = filledSlots.size >= totalSlots;
  const currentSlotFilled = filledSlots.has(currentSlot);

  if (allSlotsFilled || session.status === 'completed') {
    return {
      challenge,
      currentSlot,
      nextSlot: null,
      currentSlotFilled,
      secondsUntilNextSlot: null,
      allSlotsFilled,
    };
  }

  if (session.status === 'waiting') {
    return {
      challenge,
      currentSlot: 1,
      nextSlot: 1,
      currentSlotFilled: false,
      secondsUntilNextSlot: 0,
      allSlotsFilled: false,
    };
  }

  const nextSlot = currentSlot < totalSlots ? currentSlot + 1 : null;
  if (nextSlot === null) {
    return {
      challenge,
      currentSlot,
      nextSlot: null,
      currentSlotFilled,
      secondsUntilNextSlot: null,
      allSlotsFilled,
    };
  }

  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const nextSlotStartsAt = (nextSlot - 1) * intervalSeconds;
  const secondsUntilNextSlot = Math.max(0, nextSlotStartsAt - elapsed);

  return {
    challenge,
    currentSlot,
    nextSlot,
    currentSlotFilled,
    secondsUntilNextSlot,
    allSlotsFilled: false,
  };
}

export interface HourlyBucket {
  hourLabel: string;
  hourIndex: number;
  actions: number;
  reps: number;
  timerMinutes: number;
  photos: number;
}

export function computeHourlyActivity(bundle: SessionBundle): HourlyBucket[] {
  const hoursCount = Math.max(1, Math.min(24, Math.ceil(bundle.session.duration_seconds / 3600)));
  const buckets: HourlyBucket[] = Array.from({ length: hoursCount }, (_, idx) => ({
    hourLabel: `H${idx + 1}`,
    hourIndex: idx,
    actions: 0,
    reps: 0,
    timerMinutes: 0,
    photos: 0,
  }));

  const activeLogs = bundle.logs.filter((l) => !l.deleted_at);
  if (activeLogs.length === 0) return buckets;

  const anchorMs = bundle.session.started_at
    ? new Date(bundle.session.started_at).getTime()
    : Math.min(...activeLogs.map((l) => new Date(l.created_at).getTime()));

  const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));

  for (const log of activeLogs) {
    const offsetSec = Math.max(0, (new Date(log.created_at).getTime() - anchorMs) / 1000);
    const idx = Math.min(hoursCount - 1, Math.floor(offsetSec / 3600));
    const bucket = buckets[idx];
    bucket.actions += 1;

    const challenge = challengeById.get(log.challenge_id);
    if (challenge?.type === 'counter') {
      bucket.reps += Math.max(0, Number(log.delta_value));
    } else if (challenge?.type === 'timer') {
      bucket.timerMinutes += Math.round((Math.max(0, Number(log.delta_value)) / 60) * 10) / 10;
    }
    if (log.photo_path) {
      bucket.photos += 1;
    }
  }

  return buckets;
}

/**
 * Compte la fréquence des durées de session de l'utilisateur (hors `excludeSeconds`, défaut 3600s),
 * trie par fréquence décroissante puis date la plus récente en cas d'égalité, et complète
 * sans doublon jusqu'à `limit` (défaut 3) avec `fallbacksSeconds` (défaut `[1800, 7200, 21600]`).
 */
export function getFrequentSessionDurations(
  bundles: SessionBundle[],
  options?: { excludeSeconds?: number; limit?: number; fallbacksSeconds?: number[] },
): number[] {
  const excludeSeconds = options?.excludeSeconds ?? 3600;
  const limit = Math.max(0, Math.floor(options?.limit ?? 3));
  if (limit === 0) return [];

  const fallbacksSeconds = options?.fallbacksSeconds ?? [1800, 7200, 21600];

  const statsByDuration = new Map<number, { duration: number; count: number; latestMs: number }>();

  for (const bundle of bundles) {
    const duration = Math.round(bundle.session.duration_seconds);
    if (!Number.isFinite(duration) || duration <= 0 || duration === excludeSeconds) continue;

    const rawDate = bundle.session.started_at || bundle.session.created_at;
    const parsedMs = new Date(rawDate).getTime();
    const sessionMs = Number.isFinite(parsedMs) ? parsedMs : 0;

    const prev = statsByDuration.get(duration);
    if (!prev) {
      statsByDuration.set(duration, { duration, count: 1, latestMs: sessionMs });
    } else {
      prev.count += 1;
      if (sessionMs > prev.latestMs) {
        prev.latestMs = sessionMs;
      }
    }
  }

  const sorted = Array.from(statsByDuration.values()).sort(
    (a, b) => b.count - a.count || b.latestMs - a.latestMs || a.duration - b.duration,
  );

  const result: number[] = [];
  const seen = new Set<number>();

  for (const entry of sorted) {
    if (result.length >= limit) break;
    seen.add(entry.duration);
    result.push(entry.duration);
  }

  for (const rawFallback of fallbacksSeconds) {
    if (result.length >= limit) break;
    const fb = Math.round(rawFallback);
    if (!Number.isFinite(fb) || fb <= 0 || fb === excludeSeconds || seen.has(fb)) continue;
    seen.add(fb);
    result.push(fb);
  }

  return result;
}
