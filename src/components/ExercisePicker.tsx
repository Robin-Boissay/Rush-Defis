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
  findMatchedExerciseAlias,
  getCanonicalExerciseById,
  normalizeExerciseText,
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
  /** Mode champ unique : l'input sert directement de champ Titre + recherche temps réel */
  unified?: boolean;
  /** Identifiant HTML transmis à l'input (utile avec un <label htmlFor={inputId}>) */
  inputId?: string;
  /** Placeholder personnalisé de l'input */
  placeholder?: string;
  /** Focus automatique de l'input */
  autoFocus?: boolean;
  /** Longueur maximale de saisie (défaut 120 en mode unified) */
  maxLength?: number;
  onSelectExercise: (exercise: ExerciseDefinition) => void;
  onClearExercise: () => void;
  /** Appelé à chaque frappe en mode unified */
  onValueChange?: (val: string) => void;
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
  unified = false,
  inputId,
  placeholder,
  autoFocus = false,
  maxLength,
  onSelectExercise,
  onClearExercise,
  onValueChange,
  onUseCustomText,
}: ExercisePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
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

  const inputValue = unified ? value : query;

  // En mode unifié, si l'exercice sélectionné correspond exactement au texte affiché,
  // ouvrir le menu via le chevron/focus permet de parcourir tout le catalogue.
  const isShowingSelectedInUnified = Boolean(
    unified &&
      selectedExercise &&
      normalizeExerciseText(value) === normalizeExerciseText(selectedExercise.name),
  );

  const activeSearchQuery = unified ? (isShowingSelectedInUnified ? '' : value) : query;
  const trimmedSearch = activeSearchQuery.trim();

  const detectedFromTitle = useMemo(() => {
    if (selectedExercise) return null;
    if (!value.trim()) return null;
    return resolveCanonicalExercise({ title: value, category: 'sport' }, exercises);
  }, [selectedExercise, value, exercises]);

  const filteredExercises = useMemo(() => {
    const matches = searchExercises(activeSearchQuery, exercises);
    if (trimmedSearch) {
      // Préserver strictement le classement par pertinence (exact > préfixe > alias > sous-chaîne)
      return matches;
    }
    // Sans recherche : afficher d'abord les plus faits puis le reste du catalogue
    const topIds = new Set(mostUsed.map((m) => m.exercise.id));
    const orderedTop = mostUsed
      .map((m) => exercises.find((e) => e.id === m.exercise.id))
      .filter((e): e is ExerciseDefinition => Boolean(e));
    const others = matches.filter((e) => !topIds.has(e.id));
    return [...orderedTop, ...others];
  }, [activeSearchQuery, trimmedSearch, exercises, mostUsed]);

  const hasExactCatalogNameMatch = useMemo(() => {
    if (!trimmedSearch) return false;
    const normSearch = normalizeExerciseText(trimmedSearch);
    return exercises.some((ex) => normalizeExerciseText(ex.name) === normSearch);
  }, [trimmedSearch, exercises]);

  const showCustomOption = Boolean(
    trimmedSearch && !hasExactCatalogNameMatch && (unified || onUseCustomText),
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleInputChange = (nextVal: string) => {
    if (unified) {
      if (
        selectedExercise &&
        normalizeExerciseText(nextVal) !== normalizeExerciseText(selectedExercise.name)
      ) {
        onClearExercise();
      }
      onValueChange?.(nextVal);
    } else {
      setQuery(nextVal);
    }
    if (!open) setOpen(true);
  };

  const handlePick = (exercise: ExerciseDefinition) => {
    if (disabled) return;
    onSelectExercise(exercise);
    if (!unified) {
      setQuery('');
    }
    setOpen(false);
  };

  const handleClearInput = () => {
    if (disabled) return;
    if (unified) {
      if (selectedExercise) {
        onClearExercise();
      }
      onValueChange?.('');
      setOpen(true);
    } else {
      setQuery('');
    }
    inputRef.current?.focus();
  };

  const handleUseCustom = () => {
    if (!trimmedSearch || disabled) return;
    onClearExercise();
    if (onUseCustomText) {
      onUseCustomText(trimmedSearch);
    } else if (unified) {
      onValueChange?.(trimmedSearch);
    }
    if (!unified) {
      setQuery('');
    }
    setOpen(false);
  };

  const topMostUsed = mostUsed.slice(0, compact ? 4 : 6);

  const resolvedPlaceholder =
    placeholder ??
    (unified
      ? 'Rechercher un exercice (pompes, planche, squats...) ou saisir librement'
      : selectedExercise
        ? `Catalogue : ${selectedExercise.name} (changer d’exercice...)`
        : 'Choisir un exercice sport (pompes, gainage, squats...) ou saisir librement');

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

      {/* Champ de recherche / titre unifié + liste déroulante */}
      <div className="space-y-1.5">
        <div className="relative">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              {unified && selectedExercise ? (
                <Dumbbell className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sage" />
              ) : (
                <Search
                  className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted ${
                    unified ? 'h-4 w-4' : 'h-3.5 w-3.5'
                  }`}
                />
              )}
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                autoComplete="off"
                autoFocus={autoFocus}
                maxLength={maxLength ?? (unified ? 120 : undefined)}
                value={inputValue}
                disabled={disabled}
                role="combobox"
                aria-expanded={open}
                aria-autocomplete="list"
                onFocus={() => setOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && open) {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(false);
                  }
                }}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={resolvedPlaceholder}
                aria-label={
                  unified
                    ? 'Titre du défi ou recherche d’exercice sport'
                    : 'Rechercher un exercice dans le catalogue sport'
                }
                className={`w-full rounded-lg border bg-canvas text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-50 ${
                  unified
                    ? `${selectedExercise ? 'border-sage/45' : 'border-hairline-strong'} py-2.5 pl-9 ${
                        inputValue ? 'pr-14' : 'pr-9'
                      } text-sm`
                    : 'border-hairline-strong py-2 pl-8 pr-9 text-xs'
                }`}
              />

              {unified ? (
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                  {inputValue && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={handleClearInput}
                      className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
                      aria-label="Effacer le texte"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setOpen((prev) => !prev)}
                    className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
                    aria-label="Ouvrir le catalogue d’exercices"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              ) : inputValue ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={handleClearInput}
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

            {!unified && selectedExercise && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sage/35 bg-sage-soft px-2.5 py-2 text-[11px] font-semibold text-sage">
                <Dumbbell className="h-3 w-3" />
                <span className="max-w-28 truncate">{selectedExercise.name}</span>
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

          {/* Liste déroulante ancrée directement sous l'input */}
          {open && (
            <div
              role="listbox"
              aria-label="Catalogue d’exercices sport"
              className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-hairline-strong bg-surface-elevated p-1.5 shadow-2xl"
            >
              {filteredExercises.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-ink-secondary">
                  Aucun exercice du catalogue ne correspond à « {trimmedSearch} ».
                </div>
              ) : (
                filteredExercises.map((ex) => {
                  const stat = usageById.get(ex.id);
                  const isSelected = selectedExercise?.id === ex.id;
                  const matchedAlias = trimmedSearch
                    ? findMatchedExerciseAlias(ex, trimmedSearch)
                    : null;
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
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">{ex.name}</p>
                            {matchedAlias && (
                              <span className="shrink-0 rounded border border-copper/30 bg-copper-soft px-1.5 py-0.5 text-[10px] font-medium text-copper">
                                alias : {matchedAlias}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[10px] text-ink-muted">
                            {ex.default_type === 'timer'
                              ? 'Chrono'
                              : `Compteur · ${ex.default_unit}`}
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

              {showCustomOption && (
                <div className="mt-1 border-t border-hairline pt-1">
                  <button
                    type="button"
                    onClick={handleUseCustom}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
                  >
                    <span className="truncate">
                      Utiliser <strong className="text-ink">« {trimmedSearch} »</strong> en exercice
                      personnalisé
                    </span>
                    <span className="shrink-0 text-[10px] text-ink-muted">Libre</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Indicateur discret en mode unifié quand un exercice du catalogue est sélectionné */}
        {unified && selectedExercise && !open && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5 text-sage">
              <Check className="h-3 w-3 shrink-0" />
              <span>
                Catalogue ·{' '}
                {selectedExercise.default_type === 'timer'
                  ? 'Chrono'
                  : `Compteur (${selectedExercise.default_unit})`}
              </span>
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={onClearExercise}
              className="text-[11px] text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
            >
              Passer en libre
            </button>
          </div>
        )}

        {/* Reconnaissance anti-doublon si l'utilisateur a saisi un alias librement */}
        {!selectedExercise && detectedFromTitle && !open && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sage/35 bg-sage-soft px-3 py-1.5 text-[11px] text-ink">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-sage" />
              <span>
                Reconnu comme <strong className="text-sage">{detectedFromTitle.name}</strong>{' '}
                (regroupé dans tes stats sans doublon)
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
      </div>
    </div>
  );
}
