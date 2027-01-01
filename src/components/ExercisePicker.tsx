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
          <p className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            <Flame className="h-3.5 w-3.5 text-copper" />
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
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'border-sage/45 bg-sage-soft text-sage'
                      : 'border-hairline bg-surface-elevated/70 text-ink hover:border-hairline-strong hover:bg-surface-elevated'
                  }`}
                >
                  <span>{stat.exercise.name}</span>
                  <span
                    className={`font-mono-num text-[10px] ${
                      active
                        ? 'text-sage'
                        : stat.kind === 'timer'
                          ? 'text-steel'
                          : 'text-ink-muted'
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
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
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
              className="w-full rounded-lg border border-hairline-strong bg-canvas py-2 pl-8 pr-9 text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-50"
            />
            {query ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                aria-label="Effacer la recherche"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setOpen((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                aria-label="Ouvrir le catalogue d’exercices"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>

          {selectedExercise && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sage/35 bg-sage-soft px-2.5 py-2 text-[11px] font-semibold text-sage">
              <Dumbbell className="h-3 w-3" />
              <span className="max-w-[110px] truncate">{selectedExercise.name}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={onClearExercise}
                className="ml-0.5 rounded p-0.5 text-sage/80 hover:bg-sage/20 hover:text-ink cursor-pointer"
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
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sage/35 bg-sage-soft px-3 py-1.5 text-[11px] text-ink">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-sage" />
              <span>
                Reconnu comme <strong className="text-sage">{detectedFromTitle.name}</strong> (regroupé dans tes stats sans doublon)
              </span>
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handlePick(detectedFromTitle)}
              className="rounded-md bg-sage/20 px-2 py-0.5 text-[11px] font-semibold text-sage hover:bg-sage/30 cursor-pointer"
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
            className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-hairline-strong bg-surface-elevated p-1.5 shadow-2xl"
          >
            {filteredExercises.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-ink-secondary">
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
                        ? 'bg-sage-soft text-ink'
                        : 'text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                          ex.default_type === 'timer'
                            ? 'border-steel/35 bg-steel-soft text-steel'
                            : 'border-sage/35 bg-sage-soft text-sage'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-ink">{ex.name}</p>
                        <p className="truncate text-[10px] text-ink-muted">
                          {ex.default_type === 'timer' ? 'Chrono' : `Compteur · ${ex.default_unit}`}
                          {' · '}
                          paliers {ex.default_quick_steps.join(', ')}
                          {ex.default_type === 'timer' ? 's' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {stat && (
                        <span className="rounded-md border border-hairline bg-surface px-2 py-0.5 font-mono-num text-[10px] text-ink-secondary">
                          {formatUsageMetric(stat)} · {stat.sessionCount} sess.
                        </span>
                      )}
                      {isSelected && <Check className="h-3.5 w-3.5 text-sage" />}
                    </div>
                  </button>
                );
              })
            )}

            {query.trim() && onUseCustomText && (
              <div className="mt-1 border-t border-hairline pt-1">
                <button
                  type="button"
                  onClick={handleUseCustom}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
                >
                  <span className="truncate">
                    Utiliser <strong className="text-ink">« {query.trim()} »</strong> en exercice personnalisé
                  </span>
                  <span className="shrink-0 text-[10px] text-ink-muted">Libre</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
