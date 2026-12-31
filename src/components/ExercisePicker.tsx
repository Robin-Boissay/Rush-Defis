import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Dumbbell,
  Flame,
  Hash,
  Search,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import type { ExerciseDefinition } from '../types';
import {
  getCanonicalExerciseById,
  resolveCanonicalExercise,
  searchExercises,
  type ExerciseUsageStat,
} from '../lib/exercises';
import { formatHumanDuration } from '../lib/format';

export interface ExercisePickerProps {
  exercises: ExerciseDefinition[];
  mostUsed: ExerciseUsageStat[];
  selectedExerciseId: string | null;
  value: string;
  disabled?: boolean;
  compact?: boolean;
  onSelectExercise: (exercise: ExerciseDefinition) => void;
  onClearExercise: () => void;
  onUseCustomText?: (customTitle: string) => void;
}

function formatUsageMetric(stat: ExerciseUsageStat): string {
  if (stat.kind === 'timer') {
    return formatHumanDuration(stat.totalValue);
  }
  return stat.totalValue.toLocaleString('fr-FR');
}

export function ExercisePicker({
  exercises,
  mostUsed,
  selectedExerciseId,
  value,
  disabled = false,
  compact = false,
  onSelectExercise,
  onClearExercise,
  onUseCustomText,
}: ExercisePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedExercise = useMemo(
    () => getCanonicalExerciseById(selectedExerciseId, exercises),
    [selectedExerciseId, exercises],
  );

  const usageById = useMemo(
    () => new Map(mostUsed.map((stat) => [stat.exercise.id, stat])),
    [mostUsed],
  );

  const detectedFromTitle = useMemo(() => {
    if (selectedExercise) return null;
    if (!value.trim()) return null;
    return resolveCanonicalExercise({ title: value, category: 'sport' }, exercises);
  }, [selectedExercise, value, exercises]);

  const filteredExercises = useMemo(() => {
    const matches = searchExercises(query, exercises);
    if (query.trim()) {
      // Prioriser légèrement les exercices déjà pratiqués par l'utilisateur parmi les résultats filtrés
      return [...matches].sort((a, b) => {
        const aUsed = usageById.has(a.id) ? 1 : 0;
        const bUsed = usageById.has(b.id) ? 1 : 0;
        if (bUsed !== aUsed) return bUsed - aUsed;
        return 0;
      });
    }
    // Sans recherche : afficher d'abord les plus faits puis le reste du catalogue
    const topIds = new Set(mostUsed.map((m) => m.exercise.id));
    const orderedTop = mostUsed
      .map((m) => exercises.find((e) => e.id === m.exercise.id))
      .filter((e): e is ExerciseDefinition => Boolean(e));
    const others = matches.filter((e) => !topIds.has(e.id));
    return [...orderedTop, ...others];
  }, [query, exercises, mostUsed, usageById]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handlePick = (exercise: ExerciseDefinition) => {
    if (disabled) return;
    onSelectExercise(exercise);
    setQuery('');
    setOpen(false);
  };

  const handleUseCustom = () => {
    const trimmed = query.trim();
    if (!trimmed || disabled) return;
    onClearExercise();
    onUseCustomText?.(trimmed);
    setQuery('');
    setOpen(false);
  };

  const topMostUsed = mostUsed.slice(0, compact ? 4 : 6);

  return (
    <div ref={containerRef} className="space-y-2.5">
      {/* Suggestions personnalisées : exercices les plus faits */}
      {topMostUsed.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            Tes exercices les plus faits
          </p>
          <div className="flex flex-wrap gap-1.5">
            {topMostUsed.map((stat) => {
              const active = selectedExercise?.id === stat.exercise.id;
              return (
                <button
                  key={stat.exercise.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePick(stat.exercise)}
                  title={`${stat.exercise.name} — ${stat.sessionCount} session${stat.sessionCount > 1 ? 's' : ''}, ${stat.logCount} séries`}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-900/80 text-zinc-200 hover:border-emerald-500/40 hover:bg-zinc-900'
                  }`}
                >
                  <span>{stat.exercise.name}</span>
                  <span
                    className={`font-mono-num text-[10px] ${
                      active
                        ? 'text-emerald-200'
                        : stat.kind === 'timer'
                          ? 'text-sky-300'
                          : 'text-zinc-400'
                    }`}
                  >
                    {formatUsageMetric(stat)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sélecteur / autocomplétion du catalogue */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              disabled={disabled}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!open) setOpen(true);
              }}
              placeholder={
                selectedExercise
                  ? `Catalogue : ${selectedExercise.name} (changer d’exercice...)`
                  : 'Choisir un exercice sport (pompes, gainage, squats...) ou saisir librement'
              }
              aria-label="Rechercher un exercice dans le catalogue sport"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-8 pr-9 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-50"
            />
            {query ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                aria-label="Effacer la recherche"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setOpen((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                aria-label="Ouvrir le catalogue d’exercices"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>

          {selectedExercise && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-semibold text-emerald-300">
              <Dumbbell className="h-3 w-3" />
              <span className="max-w-[110px] truncate">{selectedExercise.name}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={onClearExercise}
                className="ml-0.5 rounded p-0.5 text-emerald-300/80 hover:bg-emerald-500/20 hover:text-emerald-100 cursor-pointer"
                title="Passer en exercice personnalisé"
                aria-label="Détacher du catalogue"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>

        {/* Reconnaissance anti-doublon si l'utilisateur a saisi un alias librement */}
        {!selectedExercise && detectedFromTitle && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                Reconnu comme <strong>{detectedFromTitle.name}</strong> (regroupé dans tes stats sans doublon)
              </span>
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handlePick(detectedFromTitle)}
              className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
            >
              Appliquer les réglages
            </button>
          </div>
        )}

        {/* Liste déroulante */}
        {open && (
          <div
            role="listbox"
            aria-label="Catalogue d’exercices sport"
            className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl"
          >
            {filteredExercises.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-zinc-400">
                Aucun exercice du catalogue ne correspond à « {query.trim()} ».
              </div>
            ) : (
              filteredExercises.map((ex) => {
                const stat = usageById.get(ex.id);
                const isSelected = selectedExercise?.id === ex.id;
                const Icon = ex.default_type === 'timer' ? Timer : Hash;

                return (
                  <button
                    key={ex.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handlePick(ex)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                          ex.default_type === 'timer'
                            ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-zinc-100">{ex.name}</p>
                        <p className="truncate text-[10px] text-zinc-500">
                          {ex.default_type === 'timer' ? 'Chrono' : `Compteur · ${ex.default_unit}`}
                          {' · '}
                          paliers {ex.default_quick_steps.join(', ')}
                          {ex.default_type === 'timer' ? 's' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {stat && (
                        <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono-num text-[10px] text-zinc-300">
                          {formatUsageMetric(stat)} · {stat.sessionCount} sess.
                        </span>
                      )}
                      {isSelected && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>
                  </button>
                );
              })
            )}

            {query.trim() && onUseCustomText && (
              <div className="mt-1 border-t border-zinc-800/80 pt-1">
                <button
                  type="button"
                  onClick={handleUseCustom}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-300 hover:bg-zinc-900 cursor-pointer"
                >
                  <span className="truncate">
                    Utiliser <strong className="text-zinc-100">« {query.trim()} »</strong> en exercice personnalisé
                  </span>
                  <span className="shrink-0 text-[10px] text-zinc-500">Libre</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
