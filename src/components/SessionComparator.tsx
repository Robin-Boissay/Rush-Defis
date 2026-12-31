import { useState } from 'react';
import { ArrowLeftRight, Camera, CheckCircle2, Clock, Timer, Trophy } from 'lucide-react';
import type { SessionBundle } from '../types';
import { computeStandings, getActiveLogs, getSessionElapsedSeconds } from '../lib/stats';
import { formatHumanDuration, formatShortDate } from '../lib/format';

interface SessionComparatorProps {
  bundles: SessionBundle[];
}

function summarizeBundle(bundle: SessionBundle) {
  const standings = computeStandings(bundle);
  const activeLogs = getActiveLogs(bundle.logs);
  const chMap = new Map(bundle.challenges.map((c) => [c.id, c]));
  const totalReps = activeLogs
    .filter((l) => chMap.get(l.challenge_id)?.type === 'counter')
    .reduce((acc, l) => acc + Math.max(0, Number(l.delta_value)), 0);
  const totalTimerSec = activeLogs
    .filter((l) => chMap.get(l.challenge_id)?.type === 'timer')
    .reduce((acc, l) => acc + Math.max(0, Number(l.delta_value)), 0);
  const photosCount = activeLogs.filter((l) => Boolean(l.photo_path || l.photo_url)).length;
  const elapsedSec = getSessionElapsedSeconds(bundle.session);
  const mvp = standings.participants[0];

  return {
    completedChallenges: standings.completedChallengesCount,
    totalChallenges: standings.totalChallengeInstances,
    elapsedSec,
    totalReps: Math.round(totalReps),
    totalTimerSec,
    photosCount,
    actionsCount: activeLogs.length,
    participantsCount: bundle.participants.length,
    mvpName: mvp && mvp.points > 0 ? mvp.profile.display_name : '—',
  };
}

export function SessionComparator({ bundles }: SessionComparatorProps) {
  const [leftId, setLeftId] = useState<string>(() => bundles[0]?.session.id || '');
  const [rightId, setRightId] = useState<string>(() => bundles[1]?.session.id || bundles[0]?.session.id || '');

  if (bundles.length < 2) return null;

  const leftBundle = bundles.find((b) => b.session.id === leftId) || bundles[0];
  const rightBundle = bundles.find((b) => b.session.id === rightId) || bundles[1];

  const left = summarizeBundle(leftBundle);
  const right = summarizeBundle(rightBundle);

  const rows = [
    {
      label: 'Défis réussis',
      icon: CheckCircle2,
      leftDisplay: `${left.completedChallenges} / ${left.totalChallenges}`,
      rightDisplay: `${right.completedChallenges} / ${right.totalChallenges}`,
      winner:
        left.completedChallenges > right.completedChallenges
          ? 'left'
          : right.completedChallenges > left.completedChallenges
            ? 'right'
            : 'tie',
    },
    {
      label: 'Durée jouée',
      icon: Clock,
      leftDisplay: formatHumanDuration(left.elapsedSec),
      rightDisplay: formatHumanDuration(right.elapsedSec),
      winner:
        left.elapsedSec > right.elapsedSec
          ? 'left'
          : right.elapsedSec > left.elapsedSec
            ? 'right'
            : 'tie',
    },
    {
      label: 'Répétitions groupe',
      icon: Trophy,
      leftDisplay: left.totalReps.toLocaleString('fr-FR'),
      rightDisplay: right.totalReps.toLocaleString('fr-FR'),
      winner:
        left.totalReps > right.totalReps
          ? 'left'
          : right.totalReps > left.totalReps
            ? 'right'
            : 'tie',
    },
    {
      label: 'Chrono cumulé',
      icon: Timer,
      leftDisplay: formatHumanDuration(left.totalTimerSec),
      rightDisplay: formatHumanDuration(right.totalTimerSec),
      winner:
        left.totalTimerSec > right.totalTimerSec
          ? 'left'
          : right.totalTimerSec > left.totalTimerSec
            ? 'right'
            : 'tie',
    },
    {
      label: 'Photos souvenirs',
      icon: Camera,
      leftDisplay: String(left.photosCount),
      rightDisplay: String(right.photosCount),
      winner:
        left.photosCount > right.photosCount
          ? 'left'
          : right.photosCount > left.photosCount
            ? 'right'
            : 'tie',
    },
  ] as const;

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
          <ArrowLeftRight className="h-4 w-4 text-indigo-400" />
          Comparateur de sessions
        </h2>
        <p className="text-xs text-zinc-400">
          Compare deux éditions côte à côte pour voir votre progression.
        </p>
      </div>

      {/* Sélecteurs */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Session A
          </label>
          <select
            aria-label="Choisir la session A"
            value={leftBundle.session.id}
            onChange={(e) => setLeftId(e.target.value)}
            className="w-full min-w-0 truncate rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-3 pr-8 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          >
            {bundles.map((b) => (
              <option key={b.session.id} value={b.session.id}>
                {b.session.title} ({formatShortDate(b.session.started_at || b.session.created_at)})
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
            Session B
          </label>
          <select
            aria-label="Choisir la session B"
            value={rightBundle.session.id}
            onChange={(e) => setRightId(e.target.value)}
            className="w-full min-w-0 truncate rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-3 pr-8 text-xs text-zinc-100 focus:border-indigo-500/60 focus:outline-none"
          >
            {bundles.map((b) => (
              <option key={b.session.id} value={b.session.id}>
                {b.session.title} ({formatShortDate(b.session.started_at || b.session.created_at)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tableau comparatif */}
      <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800 bg-zinc-950/70">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <div
              key={row.label}
              className="grid grid-cols-3 items-center gap-2 px-3.5 py-2.5 text-xs"
            >
              <span
                className={`font-mono-num text-sm font-bold ${
                  row.winner === 'left' ? 'text-emerald-400' : 'text-zinc-200'
                }`}
              >
                {row.leftDisplay}
              </span>
              <span className="flex items-center justify-center gap-1.5 text-center text-[11px] text-zinc-400">
                <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500 hidden sm:inline" />
                {row.label}
              </span>
              <span
                className={`text-right font-mono-num text-sm font-bold ${
                  row.winner === 'right' ? 'text-indigo-300' : 'text-zinc-200'
                }`}
              >
                {row.rightDisplay}
              </span>
            </div>
          );
        })}

        <div className="grid grid-cols-3 items-center gap-2 px-3.5 py-2.5 text-xs">
          <span className="truncate font-semibold text-emerald-300">{left.mvpName}</span>
          <span className="text-center text-[11px] text-zinc-400">MVP</span>
          <span className="truncate text-right font-semibold text-indigo-300">{right.mvpName}</span>
        </div>
      </div>
    </section>
  );
}
