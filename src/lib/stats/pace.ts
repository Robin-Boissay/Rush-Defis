import type { Challenge, Session } from '../../types';
import { formatHumanDuration } from '../format';
import { getSessionElapsedSeconds, hasSessionTimeLimit, isTimeRaceSession } from './clock';

export interface ChallengeTargetPace {
  remainingValue: number;
  remainingSeconds: number;
  ratePerHour: number;
  perPersonRatePerHour: number | null;
  perPersonRemainingValue: number | null;
  status: 'waiting' | 'active' | 'paused';
  isUnderOneHour: boolean;
  label: string;
  perPersonLabel: string | null;
}

export function computeChallengeTargetPace(params: {
  challenge: Challenge;
  currentValue: number;
  effectiveTarget: number;
  remainingSeconds: number;
  sessionStatus: Session['status'];
  groupSize?: number;
}): ChallengeTargetPace | null {
  const { challenge, currentValue, effectiveTarget, remainingSeconds, sessionStatus, groupSize } =
    params;
  if (sessionStatus === 'completed' || challenge.type === 'boolean') return null;
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return null;
  if (!Number.isFinite(effectiveTarget) || effectiveTarget <= 0) return null;

  const safeCurrent = Number.isFinite(currentValue) ? Math.max(0, currentValue) : 0;
  const remainingValue = Math.max(0, effectiveTarget - safeCurrent);
  if (remainingValue <= 0) return null;

  const remainingHours = remainingSeconds / 3600;
  const isUnderOneHour = remainingSeconds < 3600;
  const normalizedGroupSize =
    typeof groupSize === 'number' && Number.isFinite(groupSize) && groupSize > 1
      ? Math.floor(groupSize)
      : 1;
  const hasPerPersonSplit =
    normalizedGroupSize > 1 && (challenge.type === 'counter' || challenge.type === 'timer');

  const ratePerHour =
    challenge.type === 'photo_periodic'
      ? Math.max(0.1, Math.ceil((remainingValue / remainingHours) * 10) / 10)
      : Math.ceil(remainingValue / remainingHours);

  const perPersonRatePerHour = hasPerPersonSplit
    ? Math.ceil(remainingValue / (remainingHours * normalizedGroupSize))
    : null;
  const perPersonRemainingValue = hasPerPersonSplit
    ? Math.ceil(remainingValue / normalizedGroupSize)
    : null;

  const unitSuffix = challenge.unit ? ` ${challenge.unit}` : '';

  if (!isUnderOneHour) {
    const hours = Math.floor(remainingSeconds / 3600);
    const mins = Math.floor((remainingSeconds % 3600) / 60);
    const timeStr = mins >= 5 ? `${hours}h${String(mins).padStart(2, '0')}` : `${hours}h`;
    const prefix =
      sessionStatus === 'waiting'
        ? `Prévu sur ${timeStr}`
        : sessionStatus === 'paused'
          ? `En pause (${timeStr})`
          : `Il reste ${timeStr}`;
    const suffix = sessionStatus === 'waiting' ? 'conseillé' : 'pour finir';

    if (challenge.type === 'counter') {
      return {
        remainingValue,
        remainingSeconds,
        ratePerHour,
        perPersonRatePerHour,
        perPersonRemainingValue,
        status: sessionStatus,
        isUnderOneHour: false,
        label: `${prefix} → ${ratePerHour}${unitSuffix}/h ${suffix}`,
        perPersonLabel:
          perPersonRatePerHour !== null
            ? `soit ~${perPersonRatePerHour}${unitSuffix}/h par pers.`
            : null,
      };
    }

    if (challenge.type === 'timer') {
      return {
        remainingValue,
        remainingSeconds,
        ratePerHour,
        perPersonRatePerHour,
        perPersonRemainingValue,
        status: sessionStatus,
        isUnderOneHour: false,
        label: `${prefix} → ${formatHumanDuration(ratePerHour)}/h ${suffix}`,
        perPersonLabel:
          perPersonRatePerHour !== null
            ? `soit ~${formatHumanDuration(perPersonRatePerHour)}/h par pers.`
            : null,
      };
    }

    // photo_periodic
    const unitLabel = ratePerHour > 1 ? 'photos' : 'photo';
    return {
      remainingValue,
      remainingSeconds,
      ratePerHour,
      perPersonRatePerHour: null,
      perPersonRemainingValue: null,
      status: sessionStatus,
      isUnderOneHour: false,
      label: `${prefix} → ${ratePerHour} ${unitLabel}/h ${suffix}`,
      perPersonLabel: null,
    };
  }

  // Moins d'une heure restante : afficher le reste concret plutôt qu'un taux horaire gonflé
  const mins = Math.max(1, Math.ceil(remainingSeconds / 60));
  const timeStr = `${mins} min`;
  const prefix =
    sessionStatus === 'waiting'
      ? `Prévu sur ${timeStr}`
      : sessionStatus === 'paused'
        ? `En pause (${timeStr})`
        : `Il reste ${timeStr}`;

  if (challenge.type === 'counter') {
    const remRounded = Math.ceil(remainingValue);
    const tail =
      sessionStatus === 'waiting'
        ? `${remRounded}${unitSuffix} à faire`
        : `encore ${remRounded}${unitSuffix} pour finir`;
    return {
      remainingValue,
      remainingSeconds,
      ratePerHour,
      perPersonRatePerHour,
      perPersonRemainingValue,
      status: sessionStatus,
      isUnderOneHour: true,
      label: `${prefix} → ${tail}`,
      perPersonLabel:
        perPersonRemainingValue !== null
          ? `soit ~${perPersonRemainingValue}${unitSuffix}/pers.`
          : null,
    };
  }

  if (challenge.type === 'timer') {
    const tail =
      sessionStatus === 'waiting'
        ? `${formatHumanDuration(remainingValue)} à tenir`
        : `encore ${formatHumanDuration(remainingValue)} à tenir`;
    return {
      remainingValue,
      remainingSeconds,
      ratePerHour,
      perPersonRatePerHour,
      perPersonRemainingValue,
      status: sessionStatus,
      isUnderOneHour: true,
      label: `${prefix} → ${tail}`,
      perPersonLabel:
        perPersonRemainingValue !== null
          ? `soit ~${formatHumanDuration(perPersonRemainingValue)}/pers.`
          : null,
    };
  }

  const remRounded = Math.ceil(remainingValue);
  const photoPlural = remRounded > 1 ? 's' : '';
  const tail =
    sessionStatus === 'waiting'
      ? `${remRounded} photo${photoPlural} à prendre`
      : `encore ${remRounded} photo${photoPlural}`;
  return {
    remainingValue,
    remainingSeconds,
    ratePerHour,
    perPersonRatePerHour: null,
    perPersonRemainingValue: null,
    status: sessionStatus,
    isUnderOneHour: true,
    label: `${prefix} → ${tail}`,
    perPersonLabel: null,
  };
}

export interface SessionGlobalPace {
  status: 'waiting' | 'completed' | 'ahead' | 'on_track' | 'behind';
  timePct: number;
  completionPct: number;
  deltaPct: number;
  label: string;
}

/**
 * Compare l'avancement global des défis au pourcentage de temps écoulé
 * afin d'indiquer si le groupe est en avance, dans le rythme ou en retard.
 */
export function computeSessionGlobalPace(
  session: Session,
  overallCompletionPct: number,
  nowMs = Date.now(),
): SessionGlobalPace {
  const safeCompletion = Math.max(0, Math.min(100, Math.round(overallCompletionPct)));
  if (session.status === 'waiting') {
    return {
      status: 'waiting',
      timePct: 0,
      completionPct: safeCompletion,
      deltaPct: 0,
      label: 'Prêt au départ',
    };
  }
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const hasLimit = hasSessionTimeLimit(session);

  if (!hasLimit) {
    if (session.status === 'completed' || safeCompletion >= 100) {
      return {
        status: 'completed',
        timePct: 100,
        completionPct: safeCompletion,
        deltaPct: 0,
        label:
          safeCompletion >= 100
            ? isTimeRaceSession(session)
              ? 'Tous arrivés !'
              : 'Objectif 100 % atteint !'
            : `Terminé à ${safeCompletion}%`,
      };
    }
    return {
      status: 'on_track',
      timePct: 0,
      completionPct: safeCompletion,
      deltaPct: 0,
      label: isTimeRaceSession(session) ? 'Course en cours' : 'Chrono libre',
    };
  }

  const timePct = Math.min(100, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100));
  const deltaPct = safeCompletion - timePct;

  if (session.status === 'completed' || safeCompletion >= 100) {
    return {
      status: 'completed',
      timePct,
      completionPct: safeCompletion,
      deltaPct,
      label: safeCompletion >= 100 ? 'Objectif 100 % atteint !' : `Terminé à ${safeCompletion}%`,
    };
  }

  if (deltaPct >= 5) {
    return {
      status: 'ahead',
      timePct,
      completionPct: safeCompletion,
      deltaPct,
      label: `En avance (+${deltaPct}%)`,
    };
  }

  if (deltaPct <= -5) {
    return {
      status: 'behind',
      timePct,
      completionPct: safeCompletion,
      deltaPct,
      label: `En retard (${deltaPct}%)`,
    };
  }

  return {
    status: 'on_track',
    timePct,
    completionPct: safeCompletion,
    deltaPct,
    label: 'Dans le rythme',
  };
}
