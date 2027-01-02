import { Clock, Swords, Users } from 'lucide-react';
import type { SessionMode } from '../../types';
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
  hours: number;
  minutes: number;
  suggestedDurations: number[];
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onModeChange: (mode: SessionMode) => void;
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
    desc: 'Chacun pour soi avec classement points',
    icon: Swords,
  },
  {
    value: 'competitive_teams',
    title: 'Équipes',
    desc: 'Équipe A vs Équipe B en direct',
    icon: Swords,
  },
];

export function CreateSessionStepFormat({
  quickStart,
  title,
  description,
  mode,
  hours,
  minutes,
  suggestedDurations,
  onTitleChange,
  onDescriptionChange,
  onModeChange,
  onHoursChange,
  onMinutesChange,
  onSelectDurationChip,
}: CreateSessionStepFormatProps) {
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
              placeholder="Ex : Session 1h — Entre amis"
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

        {/* Durée */}
        <div>
          <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Durée du chronomètre
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            {/* Puces fréquentes */}
            <div className="flex flex-wrap items-center gap-2">
              {suggestedDurations.map((durationSec) => {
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
              })}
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
