import { Clock, Swords, Timer, Trophy, Users } from 'lucide-react';
import type { SessionMode, SessionRankingRule } from '../../types';
import {
  CreateSessionQuickStart,
  type CreateSessionQuickStartProps,
} from './CreateSessionQuickStart';
import { formatDurationChip } from './wizardTypes';

export interface CreateSessionStepFormatProps {
  quickStart: CreateSessionQuickStartProps;
  title: string;
  description: string;
  mode: SessionMode;
  rankingRule: SessionRankingRule;
  hours: number;
  minutes: number;
  suggestedDurations: number[];
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onModeChange: (mode: SessionMode) => void;
  onRankingRuleChange: (rule: SessionRankingRule) => void;
  onHoursChange: (hours: number) => void;
  onMinutesChange: (minutes: number) => void;
  onSelectDurationChip: (chipHours: number, chipMinutes: number) => void;
}

const MODE_OPTIONS: {
  value: SessionMode;
  title: string;
  desc: string;
  icon: typeof Users;
}[] = [
  {
    value: 'coop',
    title: 'Coopératif',
    desc: 'Objectif 100 % collectif, sans points',
    icon: Users,
  },
  {
    value: 'competitive_solo',
    title: 'Compétitif Solo',
    desc: 'Chacun pour soi · points ou chrono',
    icon: Swords,
  },
  {
    value: 'competitive_teams',
    title: 'Équipes',
    desc: 'Équipe A vs Équipe B en direct',
    icon: Swords,
  },
];

const RACE_CAP_CHIPS = [
  { label: '10 min', hours: 0, minutes: 10 },
  { label: '15 min', hours: 0, minutes: 15 },
  { label: '30 min', hours: 0, minutes: 30 },
  { label: '1 h', hours: 1, minutes: 0 },
];

export function CreateSessionStepFormat({
  quickStart,
  title,
  description,
  mode,
  rankingRule,
  hours,
  minutes,
  suggestedDurations,
  onTitleChange,
  onDescriptionChange,
  onModeChange,
  onRankingRuleChange,
  onHoursChange,
  onMinutesChange,
  onSelectDurationChip,
}: CreateSessionStepFormatProps) {
  const isTimeRace = mode === 'competitive_solo' && rankingRule === 'time';
  const isUnlimited = isTimeRace && hours === 0 && minutes === 0;

  return (
    <div className="space-y-5 animate-home-morph">
      {/* Accès rapide Presets & Modèles + Lancement express */}
      <CreateSessionQuickStart {...quickStart} />

      {/* Titre & Description */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="session-title-input"
              className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
              Nom de la session
            </label>
            <input
              id="session-title-input"
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder={
                isTimeRace ? 'Ex : Sprint 100 pompes' : 'Ex : Session 1h — Entre amis'
              }
              className="mt-1.5 w-full min-w-0 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="session-description-input"
              className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
              Description (optionnelle)
            </label>
            <input
              id="session-description-input"
              type="text"
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Ex : Règles maison, gages..."
              className="mt-1.5 w-full min-w-0 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Mode de jeu */}
        <div className="space-y-3">
          <div>
            <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Mode de jeu
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onModeChange(opt.value)}
                    className={`flex min-w-0 items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-sage/45 bg-sage-soft text-ink'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:bg-surface-elevated/60'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-sage' : 'text-ink-muted'}`}
                    />
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-ink">{opt.title}</p>
                      <p className="text-xs text-ink-secondary">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Règle de classement spécifique à Compétitif Solo */}
          {mode === 'competitive_solo' && (
            <div
              role="group"
              aria-label="Règle de classement Compétitif Solo"
              className="rounded-xl border border-hairline-strong bg-surface/80 p-3 space-y-2 animate-home-enter"
            >
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Règle de classement Solo
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={rankingRule === 'points'}
                  onClick={() => onRankingRuleChange('points')}
                  className={`flex min-w-0 items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    rankingRule === 'points'
                      ? 'border-copper/45 bg-copper-soft text-ink'
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                  }`}
                >
                  <Trophy
                    className={`mt-0.5 h-4 w-4 shrink-0 ${rankingRule === 'points' ? 'text-copper' : 'text-ink-muted'}`}
                  />
                  <div className="min-w-0">
                    <p className="font-display text-xs font-bold text-ink">Aux points</p>
                    <p className="text-[11px] text-ink-secondary">
                      Temps fixé · le plus gros score gagne
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-pressed={rankingRule === 'time'}
                  onClick={() => onRankingRuleChange('time')}
                  className={`flex min-w-0 items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    rankingRule === 'time'
                      ? 'border-sage/45 bg-sage-soft text-ink'
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                  }`}
                >
                  <Timer
                    className={`mt-0.5 h-4 w-4 shrink-0 ${rankingRule === 'time' ? 'text-sage' : 'text-ink-muted'}`}
                  />
                  <div className="min-w-0">
                    <p className="font-display text-xs font-bold text-ink">Au chrono</p>
                    <p className="text-[11px] text-ink-secondary">
                      Course ensemble · le plus rapide à tout finir gagne
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Durée ou limite de temps optionnelle */}
        <div>
          <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            {isTimeRace ? 'Limite de temps (optionnelle)' : 'Durée du chronomètre'}
          </label>
          {isTimeRace && (
            <p className="mt-1 text-xs text-ink-secondary">
              Le chrono démarre ensemble et monte jusqu’à ce que chacun termine ses défis.
            </p>
          )}
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            {/* Puces fréquentes */}
            <div className="flex flex-wrap items-center gap-2">
              {isTimeRace ? (
                <>
                  <button
                    type="button"
                    aria-pressed={isUnlimited}
                    onClick={() => onSelectDurationChip(0, 0)}
                    className={`min-h-10 rounded-lg border px-3 py-2 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                      isUnlimited
                        ? 'border-sage/45 bg-sage-soft text-sage'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                    }`}
                  >
                    Aucune limite
                  </button>
                  {RACE_CAP_CHIPS.map((chip) => {
                    const isSelected = hours === chip.hours && minutes === chip.minutes;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onSelectDurationChip(chip.hours, chip.minutes)}
                        className={`min-h-10 rounded-lg border px-3 py-2 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-sage/45 bg-sage-soft text-sage'
                            : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </>
              ) : (
                suggestedDurations.map((durationSec) => {
                  const totalMin = Math.max(1, Math.round(durationSec / 60));
                  const chipHours = Math.floor(totalMin / 60);
                  const chipMinutes = totalMin % 60;
                  const isSelected = hours === chipHours && minutes === chipMinutes;
                  return (
                    <button
                      key={durationSec}
                      type="button"
                      onClick={() => onSelectDurationChip(chipHours, chipMinutes)}
                      className={`min-h-10 rounded-lg border px-3 py-2 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-sage/45 bg-sage-soft text-sage'
                          : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                      }`}
                    >
                      {formatDurationChip(durationSec)}
                    </button>
                  );
                })
              )}
            </div>

            {/* Saisie manuelle heures / minutes */}
            <div className="inline-flex max-w-full items-center gap-2.5 self-start rounded-xl border border-hairline-strong bg-surface px-3 py-2">
              <Clock className="h-4 w-4 shrink-0 text-sage" />
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={72}
                  aria-label="Heures"
                  value={hours}
                  onChange={(e) => onHoursChange(Number(e.target.value) || 0)}
                  className="w-14 rounded-lg border border-hairline-strong bg-canvas px-2 py-1.5 text-center font-mono-num text-sm font-bold text-ink focus:border-copper/60 focus:outline-none"
                />
                <span className="font-mono-num text-xs font-semibold text-ink-secondary">h</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  aria-label="Minutes"
                  value={minutes}
                  onChange={(e) => onMinutesChange(Number(e.target.value) || 0)}
                  className="w-14 rounded-lg border border-hairline-strong bg-canvas px-2 py-1.5 text-center font-mono-num text-sm font-bold text-ink focus:border-copper/60 focus:outline-none"
                />
                <span className="font-mono-num text-xs font-semibold text-ink-secondary">min</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
