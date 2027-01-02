import {
  Camera,
  CheckSquare,
  ChevronDown,
  Hash,
  Info,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import type { ChallengeScope, ChallengeType } from '../../types';

export type ChallengeCategory = 'sport' | 'gaming' | 'fun' | 'other';

const TYPE_OPTIONS: { value: ChallengeType; label: string; icon: typeof CheckSquare }[] = [
  { value: 'counter', label: 'Compteur', icon: Hash },
  { value: 'timer', label: 'Chrono', icon: Timer },
  { value: 'boolean', label: 'Validation', icon: CheckSquare },
  { value: 'photo_periodic', label: 'Photo / h', icon: Camera },
];

const CATEGORY_OPTIONS: { value: ChallengeCategory; label: string }[] = [
  { value: 'sport', label: 'Sport' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'fun', label: 'Fun / Photo' },
  { value: 'other', label: 'Autre' },
];

const TARGET_META: Record<
  Exclude<ChallengeType, 'boolean'>,
  { label: string; aria: string; placeholder: string }
> = {
  counter: { label: 'Objectif', aria: 'Objectif', placeholder: '100' },
  timer: { label: 'Objectif (min)', aria: 'Objectif en minutes', placeholder: '15' },
  photo_periodic: { label: 'Nb photos', aria: 'Nombre de photos', placeholder: '10' },
};

const LABEL_BASE = 'block font-mono-num font-semibold uppercase text-ink-muted';
const INPUT_BASE =
  'w-full min-w-0 rounded-lg border border-hairline-strong bg-canvas text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60';
const ADV_INPUT_BASE =
  'w-full min-w-0 rounded-lg border border-hairline-strong bg-surface font-mono-num placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60';

function formatSummary(category: ChallengeCategory, type: ChallengeType, unit: string): string {
  const catLabel = CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ?? category;
  const typeLabel = TYPE_OPTIONS.find((opt) => opt.value === type)?.label ?? type;
  const parts: string[] = [catLabel, typeLabel];
  if (type === 'timer') parts.push('min');
  else if (type === 'counter' && unit.trim()) parts.push(unit.trim());
  return parts.join(' · ');
}

function getScopeButtonClass(active: boolean, tone: 'sage' | 'steel', fullWidth: boolean): string {
  const activeStyle =
    tone === 'sage'
      ? 'border border-sage/40 bg-sage-soft text-sage'
      : 'border border-steel/40 bg-steel-soft text-steel';
  return `min-h-9 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
    fullWidth ? 'flex-1' : 'whitespace-nowrap'
  } ${active ? activeStyle : 'border border-transparent text-ink-secondary hover:text-ink'}`;
}

export interface ChallengeFormatFieldsProps {
  idPrefix: string;
  compact?: boolean;
  canCollapse: boolean;
  formatExpanded: boolean;
  onToggleFormatExpanded: () => void;
  type: ChallengeType;
  category: ChallengeCategory;
  unit: string;
  targetInput: string;
  scope: ChallengeScope;
  intervalInput?: string;
  isCoopMode: boolean;
  isTimeRace?: boolean;
  advancedOpen: boolean;
  onToggleAdvancedOpen: () => void;
  quickSteps: string;
  pointsInput: string;
  disabled?: boolean;
  onTypeChange: (next: ChallengeType) => void;
  onCategoryChange: (next: ChallengeCategory) => void;
  onUnitChange: (next: string) => void;
  onTargetChange: (next: string) => void;
  onScopeChange: (next: ChallengeScope) => void;
  onIntervalChange?: (next: string) => void;
  onQuickStepsChange: (next: string) => void;
  onPointsChange: (next: string) => void;
}

export function ChallengeFormatFields(props: ChallengeFormatFieldsProps) {
  const { idPrefix, compact = false, disabled = false, type, category, unit, scope } = props;
  const labelClass = `${LABEL_BASE} ${compact ? 'text-[10px] tracking-[0.12em]' : 'text-[11px] tracking-[0.14em]'}`;
  const inputPad = compact ? 'px-3 py-2 text-xs' : 'px-3 py-2.5 text-sm';

  const TypeIcon = TYPE_OPTIONS.find((opt) => opt.value === type)?.icon ?? Hash;
  const showFormatControls = !props.canCollapse || props.formatExpanded;
  const showIntervalField =
    type === 'photo_periodic' && typeof props.onIntervalChange === 'function';
  const showSecondaryField = type === 'counter' || showIntervalField;
  const fullScopeLabels = type === 'boolean';
  const unitSuffix = type === 'timer' ? 'min' : type === 'photo_periodic' ? 'photos' : unit.trim();
  const showQuickSteps = type === 'counter';
  const showPoints = !props.isCoopMode && !props.isTimeRace && type !== 'photo_periodic';
  const hideScope = Boolean(props.isTimeRace && type !== 'photo_periodic');

  const formatControls = (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <div>
        <span className={labelClass}>Type de défi</span>
        <div className={`mt-1.5 grid grid-cols-2 sm:grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}>
          {TYPE_OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = type === value;
            return (
              <button
                key={value}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => props.onTypeChange(value)}
                className={`flex items-center justify-center rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  compact ? 'gap-1.5 px-2 py-2' : 'flex-col gap-1 px-2 py-2.5'
                } ${
                  active
                    ? 'border-sage/45 bg-sage-soft text-sage'
                    : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={`grid gap-2.5 ${showSecondaryField ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-category-select`} className={labelClass}>
            Catégorie
          </label>
          <select
            id={`${idPrefix}-category-select`}
            value={category}
            disabled={disabled}
            onChange={(e) => props.onCategoryChange(e.target.value as ChallengeCategory)}
            className={`mt-1.5 ${INPUT_BASE} px-3 text-xs ${compact ? 'py-2' : 'py-2.5'}`}
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {type === 'counter' && (
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-unit-input`} className={labelClass}>
              Unité
            </label>
            <input
              id={`${idPrefix}-unit-input`}
              type="text"
              maxLength={32}
              value={unit}
              disabled={disabled}
              onChange={(e) => props.onUnitChange(e.target.value)}
              placeholder="pompes, wins, km..."
              className={`mt-1.5 ${INPUT_BASE} ${inputPad}`}
            />
          </div>
        )}

        {showIntervalField && props.onIntervalChange && (
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-interval-input`} className={labelClass}>
              Intervalle (min)
            </label>
            <input
              id={`${idPrefix}-interval-input`}
              type="text"
              inputMode="numeric"
              value={props.intervalInput ?? '60'}
              disabled={disabled}
              onChange={(e) => props.onIntervalChange?.(e.target.value)}
              placeholder="60"
              className={`mt-1.5 ${INPUT_BASE} font-mono-num ${inputPad}`}
            />
          </div>
        )}
      </div>
    </div>
  );

  const scopeControl = (
    <div
      role="group"
      aria-label="Portée du défi"
      className={`inline-flex items-center rounded-lg border border-hairline-strong bg-canvas p-0.5 ${
        fullScopeLabels ? 'w-full' : ''
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={scope === 'individual'}
        aria-label="Par personne"
        onClick={() => props.onScopeChange('individual')}
        className={getScopeButtonClass(scope === 'individual', 'sage', fullScopeLabels)}
      >
        {fullScopeLabels ? (
          'Par personne'
        ) : (
          <>
            <span className="sm:hidden">Par pers.</span>
            <span className="hidden sm:inline">Par personne</span>
          </>
        )}
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={scope === 'collective'}
        onClick={() => props.onScopeChange('collective')}
        className={getScopeButtonClass(scope === 'collective', 'steel', fullScopeLabels)}
      >
        Collectif
      </button>
    </div>
  );

  return (
    <>
      {props.canCollapse ? (
        <div className="rounded-lg border border-hairline bg-canvas/55">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-ink-secondary">
              <TypeIcon
                className={`h-3.5 w-3.5 shrink-0 ${type === 'timer' ? 'text-steel' : 'text-sage'}`}
              />
              <span className="truncate">{formatSummary(category, type, unit)}</span>
            </span>
            <button
              type="button"
              disabled={disabled}
              aria-expanded={props.formatExpanded}
              onClick={props.onToggleFormatExpanded}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-copper transition-colors hover:bg-copper-soft cursor-pointer disabled:opacity-50"
            >
              <SlidersHorizontal className="h-3 w-3 shrink-0" />
              <span>Personnaliser le format</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                  props.formatExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
          {showFormatControls && (
            <div className="border-t border-hairline px-3 py-3">{formatControls}</div>
          )}
        </div>
      ) : (
        formatControls
      )}

      {type === 'boolean' ? (
        !hideScope && (
          <div>
            <span className={`mb-1.5 ${labelClass}`}>Portée</span>
            {scopeControl}
          </div>
        )
      ) : (
        <div
          className={`grid items-end gap-2.5 ${hideScope ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_auto]'}`}
        >
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-target-input`} className={labelClass}>
              {TARGET_META[type].label}
            </label>
            <div className="relative mt-1.5">
              <input
                id={`${idPrefix}-target-input`}
                type="text"
                inputMode={type === 'photo_periodic' ? 'numeric' : 'decimal'}
                value={props.targetInput}
                disabled={disabled}
                aria-label={TARGET_META[type].aria}
                onChange={(e) => props.onTargetChange(e.target.value)}
                placeholder={TARGET_META[type].placeholder}
                className={`${INPUT_BASE} py-2.5 pl-3 font-mono-num text-sm ${
                  unitSuffix ? 'pr-16' : 'pr-3'
                }`}
              />
              {unitSuffix && (
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 max-w-16 truncate text-[11px] text-ink-muted">
                  {unitSuffix}
                </span>
              )}
            </div>
          </div>
          {!hideScope && (
            <div className="shrink-0">
              <span className={`mb-1.5 ${labelClass}`}>Portée</span>
              {scopeControl}
            </div>
          )}
        </div>
      )}

      {type === 'photo_periodic' && (
        <div className="flex items-start gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-[11px] text-ink-secondary">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
          <span>
            Les défis photo/heure ne rapportent pas de points et ne bloquent pas la fin de session.
          </span>
        </div>
      )}

      {(showQuickSteps || showPoints) && (
        <div className="rounded-lg border border-hairline bg-canvas/55">
          <button
            type="button"
            onClick={props.onToggleAdvancedOpen}
            aria-expanded={props.advancedOpen}
            className={`flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-ink-secondary transition-colors hover:text-ink cursor-pointer ${
              compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span>Options avancées</span>
              <span className="truncate font-mono-num text-[10px] font-normal text-ink-muted">
                {showQuickSteps && showPoints
                  ? 'Boutons rapides · points'
                  : showQuickSteps
                    ? 'Boutons rapides'
                    : 'Points'}
              </span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
                props.advancedOpen ? 'rotate-180 text-copper' : ''
              }`}
            />
          </button>

          {props.advancedOpen && (
            <div
              className={`border-t border-hairline ${
                compact ? 'grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2' : 'space-y-3 px-3.5 py-3'
              }`}
            >
              {showQuickSteps && (
                <div className="min-w-0">
                  <label htmlFor={`${idPrefix}-steps-input`} className={labelClass}>
                    {compact ? 'Boutons rapides' : 'Boutons rapides (séparés par des virgules)'}
                  </label>
                  <input
                    id={`${idPrefix}-steps-input`}
                    type="text"
                    value={props.quickSteps}
                    disabled={disabled}
                    onChange={(e) => props.onQuickStepsChange(e.target.value)}
                    placeholder="5, 10, 20, 50"
                    className={`mt-1.5 ${ADV_INPUT_BASE} px-3 py-2 text-xs text-ink`}
                  />
                  {!compact && (
                    <p className="mt-1 text-[11px] text-ink-muted">
                      Max 6 valeurs positives. Laisse vide pour utiliser 1, 5, 10, 25.
                    </p>
                  )}
                </div>
              )}

              {showPoints && (
                <div className="min-w-0">
                  <label htmlFor={`${idPrefix}-points-input`} className={labelClass}>
                    Points attribués
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id={`${idPrefix}-points-input`}
                      type="text"
                      inputMode="numeric"
                      value={props.pointsInput}
                      disabled={disabled}
                      onChange={(e) => props.onPointsChange(e.target.value)}
                      placeholder="100"
                      className={`${ADV_INPUT_BASE} py-2 pl-3 pr-10 text-sm text-copper`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono-num text-[11px] text-ink-muted">
                      pts
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
