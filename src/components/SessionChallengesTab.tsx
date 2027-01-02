import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  LayoutGrid,
  Plus,
  Rows3,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Challenge, ProgressLog, SessionBundle } from '../types';
import type { CategoryFilter, LogProgressParams, ScopeFilter } from '../hooks/useSessionController';
import { ChallengeCard } from './ChallengeCard';
import { ChallengeCompactRow } from './challengeCard/ChallengeCompactRow';

type ChallengesViewMode = 'cards' | 'compact';

const CHALLENGES_VIEW_STORAGE_KEY = 'rush_defis_challenges_view_v1';

function readChallengesViewMode(): ChallengesViewMode {
  try {
    return window.localStorage.getItem(CHALLENGES_VIEW_STORAGE_KEY) === 'compact'
      ? 'compact'
      : 'cards';
  } catch {
    return 'cards';
  }
}

function persistChallengesViewMode(mode: ChallengesViewMode): void {
  try {
    window.localStorage.setItem(CHALLENGES_VIEW_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export interface CategoryChipItem {
  readonly key: CategoryFilter;
  readonly label: string;
  readonly count: number;
}

export interface SessionChallengeFiltersState {
  completedCount: number;
  visibleCategoryChips: ReadonlyArray<CategoryChipItem>;
  filteredChallenges: Challenge[];
  activeFilteredChallenges: Challenge[];
  completedFilteredChallenges: Challenge[];
  hasActiveFilters: boolean;
  hiddenOnlyBecauseCompleted: boolean;
}

export interface SessionChallengeFilterControls {
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  filtersOpen: boolean;
  onToggleFiltersOpen: () => void;
  filterCategory: CategoryFilter;
  onFilterCategoryChange: (cat: CategoryFilter) => void;
  filterScope: ScopeFilter;
  onFilterScopeChange: (scope: ScopeFilter) => void;
  showCompleted: boolean;
  onToggleShowCompleted: () => void;
  onShowCompleted: () => void;
  onResetFilters: () => void;
}

export interface SessionChallengesTabProps {
  bundle: SessionBundle;
  currentUserId: string;
  nowMs: number;
  isHost: boolean;
  isWaiting: boolean;
  isCompleted: boolean;
  canLogProgress: boolean;
  manageMode: boolean;
  onExitManageMode: () => void;
  filterControls: SessionChallengeFilterControls;
  challengeFilters: SessionChallengeFiltersState;
  onCreateChallenge: () => void;
  onEditChallenge: (challenge: Challenge) => void;
  onDeleteChallenge: (challenge: Challenge) => void;
  onMoveChallenge: (challenge: Challenge, direction: -1 | 1) => void;
  onLog: (params: LogProgressParams) => Promise<void>;
  onUndo: (log: ProgressLog) => Promise<void>;
}

const SCOPE_OPTIONS = [
  { key: 'collective', label: 'Collectifs' },
  { key: 'individual', label: 'Par pers.' },
] as const;

export function SessionChallengesTab(props: SessionChallengesTabProps) {
  const {
    bundle: { session, participants, challenges, logs },
    currentUserId,
    nowMs,
    isHost,
    isWaiting,
    isCompleted,
    canLogProgress,
    manageMode,
    onExitManageMode,
    filterControls,
    challengeFilters,
    onCreateChallenge,
    onEditChallenge,
    onDeleteChallenge,
    onMoveChallenge,
    onLog,
    onUndo,
  } = props;

  const {
    completedCount,
    visibleCategoryChips,
    filteredChallenges,
    activeFilteredChallenges,
    completedFilteredChallenges,
    hasActiveFilters,
    hiddenOnlyBecauseCompleted,
  } = challengeFilters;

  const [viewMode, setViewMode] = useState<ChallengesViewMode>(readChallengesViewMode);
  const [expandedChallengeId, setExpandedChallengeId] = useState<string | null>(null);
  const [completedSectionOpen, setCompletedSectionOpen] = useState(true);

  useEffect(() => {
    setExpandedChallengeId(null);
    setCompletedSectionOpen(true);
  }, [session.id]);

  useEffect(() => {
    if (manageMode) setExpandedChallengeId(null);
  }, [manageMode]);

  const handleChangeViewMode = (next: ChallengesViewMode) => {
    setViewMode(next);
    setExpandedChallengeId(null);
    persistChallengesViewMode(next);
  };

  const toggleExpanded = (challengeId: string) => {
    setExpandedChallengeId((curr) => (curr === challengeId ? null : challengeId));
  };

  const isCompactView = viewMode === 'compact' && !manageMode;

  const renderChallengeList = (items: Challenge[], allowReorder: boolean) => {
    if (isCompactView) {
      return (
        <div className="space-y-2">
          {items.map((c) => (
            <ChallengeCompactRow
              key={c.id}
              session={session}
              challenge={c}
              participants={participants}
              logs={logs}
              currentUserId={currentUserId}
              nowMs={nowMs}
              disabled={!canLogProgress}
              manageMode={false}
              onEdit={onEditChallenge}
              onDelete={onDeleteChallenge}
              onLog={onLog}
              onUndo={onUndo}
              expanded={expandedChallengeId === c.id}
              onToggleExpand={() => toggleExpanded(c.id)}
            />
          ))}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((c, idx) => (
          <ChallengeCard
            key={c.id}
            session={session}
            challenge={c}
            participants={participants}
            logs={logs}
            currentUserId={currentUserId}
            nowMs={nowMs}
            disabled={!canLogProgress}
            manageMode={allowReorder && manageMode}
            canMoveUp={allowReorder && idx > 0}
            canMoveDown={allowReorder && idx < items.length - 1}
            onEdit={onEditChallenge}
            onDelete={onDeleteChallenge}
            onMoveUp={allowReorder ? (target) => onMoveChallenge(target, -1) : undefined}
            onMoveDown={allowReorder ? (target) => onMoveChallenge(target, 1) : undefined}
            onLog={onLog}
            onUndo={onUndo}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Barre sticky de recherche, filtres et mode d'affichage */}
      <div className="sticky top-14 sm:top-16 z-20 py-2.5 bg-canvas/95 backdrop-blur-sm border-b border-hairline space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={filterControls.searchQuery}
              onChange={(e) => filterControls.onSearchQueryChange(e.target.value)}
              disabled={manageMode}
              placeholder="Rechercher un défi..."
              className="h-10 w-full rounded-lg border border-hairline bg-surface pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none disabled:opacity-50"
            />
            {filterControls.searchQuery && !manageMode && (
              <button
                type="button"
                onClick={() => filterControls.onSearchQueryChange('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!manageMode && (
              <button
                type="button"
                onClick={filterControls.onToggleFiltersOpen}
                aria-expanded={filterControls.filtersOpen}
                aria-controls="challenges-filters-panel"
                className={`relative inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  filterControls.filtersOpen || hasActiveFilters
                    ? 'border-copper/50 bg-copper-soft text-copper'
                    : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filtre</span>
                {hasActiveFilters && (
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-copper" />
                )}
              </button>
            )}

            {isHost && !isCompleted && (
              <button
                type="button"
                onClick={onCreateChallenge}
                className="inline-flex h-10 items-center gap-1 rounded-lg bg-ink px-3 sm:px-3.5 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                <span className="hidden sm:inline">Nouveau défi</span>
                <span className="sm:hidden">Défi</span>
              </button>
            )}
          </div>
        </div>

        {/* Ligne secondaire compacte : compteur + toggle segmenté Cartes / Compacte */}
        {!manageMode && (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 truncate font-mono-num text-[11px] text-ink-muted">
              {hasActiveFilters && filteredChallenges.length > 0 ? (
                <span>
                  {filteredChallenges.length} défi{filteredChallenges.length > 1 ? 's' : ''} affiché
                  {filteredChallenges.length > 1 ? 's' : ''} sur {challenges.length}
                </span>
              ) : (
                <span>
                  {challenges.length} défi{challenges.length > 1 ? 's' : ''}
                  {completedCount > 0 && !isWaiting && !isCompleted && (
                    <span className="text-sage">
                      {' '}
                      · {completedCount} terminé{completedCount > 1 ? 's' : ''}
                    </span>
                  )}
                </span>
              )}
            </div>

            <div
              role="group"
              aria-label="Mode d’affichage des défis"
              className="inline-flex shrink-0 items-center rounded-lg border border-hairline bg-surface p-0.5"
            >
              <button
                type="button"
                onClick={() => handleChangeViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'cards' ? 'bg-ink text-canvas' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Cartes</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode('compact')}
                aria-pressed={viewMode === 'compact'}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'compact'
                    ? 'bg-ink text-canvas'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Rows3 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Compacte</span>
              </button>
            </div>
          </div>
        )}

        {!manageMode && filterControls.filtersOpen && (
          <div
            id="challenges-filters-panel"
            className="animate-home-enter flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {visibleCategoryChips.map((cat) => {
              const active = filterControls.filterCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => filterControls.onFilterCategoryChange(cat.key)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-ink text-canvas font-semibold'
                      : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`font-mono-num text-[10px] ${
                      active ? 'text-canvas/70' : 'text-ink-muted'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}

            <span className="mx-0.5 h-4 w-px shrink-0 bg-hairline" aria-hidden="true" />

            {SCOPE_OPTIONS.map((scopeOpt) => {
              const active = filterControls.filterScope === scopeOpt.key;
              return (
                <button
                  key={scopeOpt.key}
                  type="button"
                  onClick={() => filterControls.onFilterScopeChange(active ? 'all' : scopeOpt.key)}
                  className={`inline-flex h-8 shrink-0 items-center rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border border-copper/50 bg-copper-soft text-copper font-semibold'
                      : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                  }`}
                >
                  {scopeOpt.label}
                </button>
              );
            })}

            {!isWaiting && !isCompleted && (
              <button
                type="button"
                onClick={filterControls.onToggleShowCompleted}
                aria-pressed={filterControls.showCompleted}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  filterControls.showCompleted
                    ? 'border border-sage/50 bg-sage-soft text-sage font-semibold'
                    : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>Terminés</span>
                <span className="font-mono-num text-[10px] opacity-80">({completedCount})</span>
              </button>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={filterControls.onResetFilters}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-hairline-strong bg-surface-elevated px-2.5 text-[11px] font-medium text-ink hover:bg-surface-hover whitespace-nowrap cursor-pointer"
              >
                <X className="h-3 w-3" />
                Effacer
              </button>
            )}
          </div>
        )}
      </div>

      {manageMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-steel/35 bg-steel-soft px-3.5 py-2.5 text-xs text-ink">
          <span>
            Mode gestion actif : utilise les flèches pour réorganiser l’ordre, ou modifie / supprime
            un défi.
          </span>
          <button
            type="button"
            onClick={onExitManageMode}
            className="rounded-md bg-ink px-3 py-1 font-display text-[11px] font-bold text-canvas hover:bg-white cursor-pointer"
          >
            Terminer
          </button>
        </div>
      )}

      {/* Zone de liste */}
      <div className="space-y-3">
        {filteredChallenges.length === 0 ? (
          <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/60 p-8 text-center">
            <p className="text-sm text-ink-secondary">
              {challenges.length === 0
                ? 'Aucun défi dans cette session pour le moment.'
                : hiddenOnlyBecauseCompleted
                  ? hasActiveFilters
                    ? 'Tous les défis correspondant aux filtres sont déjà terminés.'
                    : 'Tous les défis sont terminés !'
                  : 'Aucun défi ne correspond aux filtres sélectionnés.'}
            </p>
            {(hiddenOnlyBecauseCompleted || (hasActiveFilters && !manageMode)) && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {hiddenOnlyBecauseCompleted && (
                  <button
                    type="button"
                    onClick={filterControls.onShowCompleted}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sage/45 bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage hover:bg-sage/20 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Afficher les défis terminés
                  </button>
                )}
                {hasActiveFilters && !manageMode && (
                  <button
                    type="button"
                    onClick={filterControls.onResetFilters}
                    className="rounded-lg border border-hairline-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-hover cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {activeFilteredChallenges.length > 0 &&
              renderChallengeList(activeFilteredChallenges, true)}

            {completedFilteredChallenges.length > 0 && (
              <div className={activeFilteredChallenges.length > 0 ? 'pt-2 space-y-3' : 'space-y-3'}>
                <button
                  type="button"
                  onClick={() => setCompletedSectionOpen((v) => !v)}
                  aria-expanded={completedSectionOpen}
                  className="flex w-full items-center gap-2 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-sage cursor-pointer group"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Terminé{completedFilteredChallenges.length > 1 ? 's' : ''} (
                    {completedFilteredChallenges.length})
                  </span>
                  <span
                    className="h-px flex-1 bg-hairline group-hover:bg-hairline-strong transition-colors"
                    aria-hidden="true"
                  />
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      completedSectionOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {completedSectionOpen && renderChallengeList(completedFilteredChallenges, false)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
