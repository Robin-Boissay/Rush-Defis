import { Bookmark, TrendingUp } from 'lucide-react';
import type { BuilderWorkloadSummary } from '../../lib/challengeLibrary';
import { formatHumanDuration } from '../../lib/format';
import type { Friendship, Profile, SessionMode } from '../../types';
import { Avatar } from '../Avatar';
import { MODE_LABELS, type WizardStep } from './wizardTypes';

export interface CreateSessionStepLaunchProps {
  profile: Profile;
  title: string;
  mode: SessionMode;
  isTimeRace?: boolean;
  durationSeconds: number;
  challengesCount: number;
  workloadSummary: BuilderWorkloadSummary;
  isCoopMode: boolean;
  isStep1Complete: boolean;
  isStep2Complete: boolean;
  friends: Friendship[];
  selectedFriendIds: string[];
  teamAssignments: Record<string, string>;
  teamOptions: string[];
  saveAsTemplate: boolean;
  onGoToStep: (step: WizardStep) => void;
  onToggleFriend: (friendId: string) => void;
  onTeamChange: (userId: string, teamName: string) => void;
  onSaveAsTemplateChange: (checked: boolean) => void;
}

export function CreateSessionStepLaunch({
  profile,
  title,
  mode,
  isTimeRace = false,
  durationSeconds,
  challengesCount,
  workloadSummary,
  isCoopMode,
  isStep1Complete,
  isStep2Complete,
  friends,
  selectedFriendIds,
  teamAssignments,
  teamOptions,
  saveAsTemplate,
  onGoToStep,
  onToggleFriend,
  onTeamChange,
  onSaveAsTemplateChange,
}: CreateSessionStepLaunchProps) {
  const hidePoints = isCoopMode || isTimeRace;

  return (
    <div className="space-y-5 animate-home-morph">
      {/* Récapitulatif compact */}
      <section className="rounded-xl border border-hairline-strong bg-surface p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Récapitulatif
            </p>
            <h2 className="mt-0.5 truncate font-display text-base font-bold text-ink">
              {title.trim() || 'Session sans titre'}
            </h2>
          </div>
          <span className="shrink-0 rounded-md border border-sage/35 bg-sage-soft px-2 py-0.5 font-mono-num text-[11px] font-semibold text-sage">
            {isTimeRace ? 'Solo · Au chrono' : MODE_LABELS[mode]}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-hairline bg-canvas/70 px-2.5 py-2">
            <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
              {isTimeRace ? 'Chrono' : 'Durée'}
            </p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-ink">
              {isTimeRace
                ? durationSeconds >= 60
                  ? `Max ${formatHumanDuration(durationSeconds)}`
                  : 'Sans limite'
                : durationSeconds >= 60
                  ? formatHumanDuration(durationSeconds)
                  : '—'}
            </p>
          </div>
          <div className="rounded-lg border border-hairline bg-canvas/70 px-2.5 py-2">
            <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
              Défis
            </p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-ink">{challengesCount}</p>
          </div>
          <div className="rounded-lg border border-hairline bg-canvas/70 px-2.5 py-2">
            <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
              Joueurs
            </p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-sage">
              {selectedFriendIds.length + 1}
            </p>
          </div>
        </div>

        {challengesCount > 0 && !(isTimeRace && durationSeconds <= 0) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-2.5 text-[11px] text-ink-secondary">
            <span className="inline-flex items-center gap-1 font-semibold text-ink">
              <TrendingUp className="h-3.5 w-3.5 text-sage" />
              Charge :
            </span>
            {workloadSummary.repsPerHourPerPerson > 0 && (
              <span>
                ~
                <strong className="font-mono-num text-sage">
                  {workloadSummary.repsPerHourPerPerson}
                </strong>{' '}
                reps/h/pers.
              </span>
            )}
            {workloadSummary.timerMinutesPerPerson > 0 && (
              <span>
                <strong className="font-mono-num text-steel">
                  {workloadSummary.timerMinutesPerPerson} min
                </strong>{' '}
                chrono/pers.
              </span>
            )}
            {workloadSummary.totalPhotos > 0 && (
              <span>
                <strong className="font-mono-num text-copper">{workloadSummary.totalPhotos}</strong>{' '}
                photos
              </span>
            )}
            {!hidePoints && workloadSummary.totalPoints > 0 && (
              <span className="font-mono-num font-semibold text-copper">
                {workloadSummary.totalPoints} pts
              </span>
            )}
          </div>
        )}

        {(!isStep1Complete || !isStep2Complete) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5 text-xs">
            {!isStep1Complete && (
              <button
                type="button"
                onClick={() => onGoToStep(1)}
                className="rounded-md border border-copper/45 bg-copper-soft px-2.5 py-1 text-[11px] font-semibold text-copper cursor-pointer"
              >
                Compléter le titre / durée (Étape 1)
              </button>
            )}
            {!isStep2Complete && (
              <button
                type="button"
                onClick={() => onGoToStep(2)}
                className="rounded-md border border-copper/45 bg-copper-soft px-2.5 py-1 text-[11px] font-semibold text-copper cursor-pointer"
              >
                Ajouter au moins 1 défi (Étape 2)
              </button>
            )}
          </div>
        )}
      </section>

      {/* Sélection des amis & équipes */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold tracking-tight text-ink">
              Inviter des amis
            </h2>
            <p className="text-xs text-ink-secondary">
              Ajoute tes amis maintenant ou partage le code/QR code juste après.
            </p>
          </div>
          <span className="shrink-0 font-mono-num text-xs font-semibold text-sage">
            {selectedFriendIds.length + 1} participant
            {selectedFriendIds.length > 0 ? 's' : ''}
          </span>
        </div>

        {mode === 'competitive_teams' && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-sage/35 bg-sage-soft/50 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
              <span className="truncate text-sm font-semibold text-ink">
                {profile.display_name} (Toi)
              </span>
            </div>
            <select
              aria-label="Ton équipe"
              value={teamAssignments[profile.id] || 'Équipe A'}
              onChange={(e) => onTeamChange(profile.id, e.target.value)}
              className="shrink-0 rounded-md border border-hairline-strong bg-surface-elevated px-2.5 py-1 text-xs text-ink focus:border-copper/60 focus:outline-none"
            >
              {teamOptions.map((teamName) => (
                <option key={teamName} value={teamName}>
                  {teamName}
                </option>
              ))}
            </select>
          </div>
        )}

        {friends.length === 0 ? (
          <p className="rounded-lg border border-dashed border-hairline bg-surface/50 px-3.5 py-3 text-xs text-ink-muted">
            Tu pourras inviter n’importe qui via le code de session ou le QR code dès qu’elle sera
            créée.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {friends.map((f) => {
              const friend = f.friend;
              if (!friend) return null;
              const checked = selectedFriendIds.includes(friend.id);
              return (
                <div
                  key={f.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onToggleFriend(friend.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onToggleFriend(friend.id);
                    }
                  }}
                  className={`flex min-w-0 items-center justify-between gap-3 rounded-lg border p-3 transition-colors cursor-pointer ${
                    checked
                      ? 'border-sage/45 bg-sage-soft'
                      : 'border-hairline bg-surface hover:border-hairline-strong'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={friend.display_name} src={friend.avatar_url} size="sm" />
                    <span className="truncate text-sm font-medium text-ink">
                      {friend.display_name}
                    </span>
                  </div>
                  {checked && mode === 'competitive_teams' ? (
                    <select
                      aria-label={`Équipe de ${friend.display_name}`}
                      value={teamAssignments[friend.id] || 'Équipe A'}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onTeamChange(friend.id, e.target.value)}
                      className="shrink-0 rounded-md border border-hairline-strong bg-surface-elevated px-2 py-1 text-xs text-ink focus:border-copper/60 focus:outline-none"
                    >
                      {teamOptions.map((teamName) => (
                        <option key={teamName} value={teamName}>
                          {teamName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                        checked
                          ? 'border-sage bg-sage text-canvas font-bold'
                          : 'border-hairline-strong'
                      }`}
                    >
                      {checked ? '✓' : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Enregistrer comme modèle */}
      <label className="flex items-start gap-3 rounded-xl border border-hairline bg-surface p-4 transition-colors hover:border-hairline-strong cursor-pointer">
        <input
          type="checkbox"
          checked={saveAsTemplate}
          onChange={(e) => onSaveAsTemplateChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-hairline-strong bg-canvas accent-copper cursor-pointer"
        />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
            <Bookmark className="h-3.5 w-3.5 shrink-0 text-copper" />
            Enregistrer comme modèle
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Retrouve cette configuration dans « Mes modèles » pour la relancer en 1 tap.
          </p>
        </div>
      </label>
    </div>
  );
}
