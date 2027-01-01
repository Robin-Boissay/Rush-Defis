import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Dumbbell,
  Eye,
  Flame,
  Lock,
  Medal,
  Plus,
  Save,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Wand2,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { FeaturedHighlight, Profile, SessionBundle } from '../types';
import { computeCareerAchievements, type AchievementTier } from '../lib/achievements';
import {
  MAX_FEATURED_HIGHLIGHTS,
  areHighlightListsEqual,
  computeFriendAggregatedStats,
  getDefaultFeaturedHighlights,
  getHighlightPickerOptions,
  isSameHighlight,
  reorderFeaturedHighlights,
  resolveFeaturedHighlights,
  sanitizeFeaturedHighlights,
  toggleFeaturedHighlight,
  type HighlightIconName,
  type ResolvedFeaturedHighlight,
} from '../lib/profileHighlights';
import { dataService } from '../services/dataService';

const ICON_MAP: Record<HighlightIconName, LucideIcon> = {
  trophy: Trophy,
  clock: Clock,
  flame: Flame,
  timer: Timer,
  camera: Camera,
  crown: Crown,
  target: Target,
  sparkles: Sparkles,
  zap: Zap,
  dumbbell: Dumbbell,
  medal: Medal,
};

const TIER_CARD_STYLES: Record<
  AchievementTier,
  { card: string; iconBox: string; badge: string; value: string }
> = {
  diamond: {
    card: 'border-steel/45 bg-steel-soft/75',
    iconBox: 'border-steel/35 bg-steel-soft text-steel',
    badge: 'bg-steel-soft text-steel border-steel/35',
    value: 'text-steel',
  },
  gold: {
    card: 'border-copper/45 bg-copper-soft/80',
    iconBox: 'border-copper/40 bg-copper-soft text-copper',
    badge: 'bg-copper-soft text-copper border-copper/45',
    value: 'text-copper',
  },
  silver: {
    card: 'border-hairline-strong bg-surface-elevated/70',
    iconBox: 'border-hairline-strong bg-surface-elevated text-ink',
    badge: 'bg-surface-elevated text-ink border-hairline-strong',
    value: 'text-ink',
  },
  bronze: {
    card: 'border-copper/30 bg-surface-elevated/45',
    iconBox: 'border-copper/30 bg-copper-soft/65 text-copper',
    badge: 'bg-copper-soft/70 text-copper border-copper/30',
    value: 'text-copper',
  },
};

const STAT_SLOT_STYLES = [
  {
    card: 'border-sage/35 bg-sage-soft/60',
    iconBox: 'border-sage/35 bg-sage-soft text-sage',
    badge: 'bg-sage-soft text-sage border-sage/35',
    value: 'text-sage',
  },
  {
    card: 'border-steel/35 bg-steel-soft/60',
    iconBox: 'border-steel/35 bg-steel-soft text-steel',
    badge: 'bg-steel-soft text-steel border-steel/35',
    value: 'text-steel',
  },
  {
    card: 'border-copper/35 bg-copper-soft/60',
    iconBox: 'border-copper/35 bg-copper-soft text-copper',
    badge: 'bg-copper-soft text-copper border-copper/35',
    value: 'text-copper',
  },
] as const;

interface FeaturedHighlightsSectionProps {
  items: ResolvedFeaturedHighlight[];
  isDefault?: boolean;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  emptyMessage?: string;
}

export function FeaturedHighlightsSection({
  items,
  isDefault = false,
  title = 'Vitrine mise en avant',
  subtitle,
  compact = false,
  emptyMessage = 'Aucun élément sélectionné pour le moment.',
}: FeaturedHighlightsSectionProps) {
  return (
    <section
      className={
        compact
          ? 'space-y-3'
          : 'rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-ink">
            <Sparkles className="h-4 w-4 text-copper" />
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-secondary">{subtitle}</p>}
        </div>
        {isDefault && (
          <span className="rounded-md border border-hairline bg-canvas px-2 py-0.5 font-mono-num text-[10px] font-medium text-ink-muted">
            Sélection auto
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-hairline-strong bg-canvas/50 px-4 py-6 text-center text-xs text-ink-muted">
          {emptyMessage}
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            items.length === 1
              ? 'grid-cols-1'
              : items.length === 2
                ? 'grid-cols-1 sm:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-3'
          }`}
        >
          {items.map((item, idx) => {
            const Icon = ICON_MAP[item.icon];
            const isLockedTrophy = item.kind === 'achievement' && item.unlocked === false;
            const style =
              item.kind === 'achievement' && item.tier
                ? isLockedTrophy
                  ? {
                      card: 'border-hairline bg-canvas/70',
                      iconBox: 'border-hairline bg-surface text-ink-muted',
                      badge: 'bg-surface-elevated text-ink-muted border-hairline',
                      value: 'text-ink-secondary',
                    }
                  : TIER_CARD_STYLES[item.tier]
                : STAT_SLOT_STYLES[idx % STAT_SLOT_STYLES.length];

            return (
              <div
                key={`${item.kind}:${item.id}`}
                className={`relative overflow-hidden rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${style.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${style.iconBox}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                    >
                      {item.kind === 'achievement' &&
                        (item.unlocked ? (
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        ) : (
                          <Lock className="h-2.5 w-2.5" />
                        ))}
                      {item.badgeLabel}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-ink-muted">
                      #{idx + 1}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <p className="truncate text-xs font-semibold text-ink-secondary">{item.title}</p>
                  <p className={`font-mono-num text-xl sm:text-2xl font-bold leading-tight ${style.value}`}>
                    {item.value}
                  </p>
                  <p className="line-clamp-2 text-[11px] leading-snug text-ink-secondary first-letter:uppercase">
                    {item.subtitle}
                  </p>
                </div>

                {item.kind === 'achievement' && item.unlocked === false && typeof item.progressPct === 'number' && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-ink-secondary transition-all"
                      style={{ width: `${Math.max(4, item.progressPct)}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface FeaturedHighlightsEditorProps {
  profile: Profile;
  onSaveHighlights: (highlights: FeaturedHighlight[]) => Promise<void>;
}

export function FeaturedHighlightsEditor({
  profile,
  onSaveHighlights,
}: FeaturedHighlightsEditorProps) {
  const savedHighlights = useMemo(
    () => sanitizeFeaturedHighlights(profile.featured_highlights),
    [profile.featured_highlights],
  );

  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [draft, setDraft] = useState<FeaturedHighlight[]>(savedHighlights);
  const [activeTab, setActiveTab] = useState<'stat' | 'achievement'>('stat');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(savedHighlights);
  }, [savedHighlights]);

  useEffect(() => {
    let active = true;
    setLoadingStats(true);
    dataService
      .listMySessions(profile.id)
      .then((list) => {
        if (active) setBundles(list);
      })
      .catch(() => {
        if (active) setBundles([]);
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const stats = useMemo(
    () => computeFriendAggregatedStats(profile.id, bundles),
    [profile.id, bundles],
  );
  const achievements = useMemo(
    () => computeCareerAchievements(profile.id, bundles),
    [profile.id, bundles],
  );

  const preview = useMemo(
    () => resolveFeaturedHighlights(draft, stats, achievements, { fallbackToDefault: true }),
    [draft, stats, achievements],
  );
  const selectedResolved = useMemo(
    () => resolveFeaturedHighlights(draft, stats, achievements, { fallbackToDefault: false }).items,
    [draft, stats, achievements],
  );
  const pickerOptions = useMemo(
    () => getHighlightPickerOptions(stats, achievements),
    [stats, achievements],
  );

  const statOptions = pickerOptions.filter((o) => o.kind === 'stat');
  const achievementOptions = pickerOptions.filter((o) => o.kind === 'achievement');
  const unlockedTrophiesCount = achievementOptions.filter((o) => o.unlocked).length;

  const hasChanges = !areHighlightListsEqual(draft, savedHighlights);
  const isFull = draft.length >= MAX_FEATURED_HIGHLIGHTS;

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const handleToggle = (item: FeaturedHighlight) => {
    setDraft((prev) => toggleFeaturedHighlight(prev, item));
  };

  const handleMove = (fromIdx: number, toIdx: number) => {
    setDraft((prev) => reorderFeaturedHighlights(prev, fromIdx, toIdx));
  };

  const handleApplyAuto = () => {
    setDraft(getDefaultFeaturedHighlights(stats, achievements));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveHighlights(draft);
      showFeedback('ok', 'Vitrine enregistrée sur ton profil ami !');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Erreur lors de l’enregistrement de la vitrine.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-hairline bg-surface p-5 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-ink">
            <Sparkles className="h-4 w-4 text-copper" />
            Vitrine sur ton profil ami (3 max)
          </h3>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Choisis jusqu’à 3 statistiques ou trophées à mettre en avant lorsque tes amis visitent
            ton profil.
          </p>
        </div>

        <Link
          to={`/friends/${encodeURIComponent(profile.id)}`}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs font-semibold text-ink shrink-0 transition-colors hover:bg-surface-elevated"
        >
          <Eye className="h-3.5 w-3.5 text-steel" />
          Voir mon aperçu public
        </Link>
      </div>

      {/* Aperçu en direct */}
      <div className="rounded-xl border border-hairline bg-canvas/70 p-3.5 sm:p-4">
        {loadingStats ? (
          <p className="py-4 text-center text-xs text-ink-muted">
            Chargement de tes statistiques et trophées...
          </p>
        ) : (
          <FeaturedHighlightsSection
            items={preview.items}
            isDefault={preview.isDefault}
            compact
            title="Aperçu de ta vitrine"
            subtitle={
              preview.isDefault
                ? 'Aucune sélection manuelle : tes amis verront cette sélection automatique.'
                : 'Ordre exact affiché sur ton profil ami.'
            }
          />
        )}
      </div>

      {/* Éléments sélectionnés + réordonnancement */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Éléments sélectionnés ({draft.length} / {MAX_FEATURED_HIGHLIGHTS})
          </span>
          <button
            type="button"
            onClick={handleApplyAuto}
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
          >
            <Wand2 className="h-3 w-3 text-copper" />
            Suggestions auto
          </button>
        </div>

        {selectedResolved.length === 0 ? (
          <p className="rounded-lg border border-dashed border-hairline-strong bg-canvas/40 px-3.5 py-3 text-xs text-ink-muted">
            Aucun élément choisi manuellement. Sélectionne jusqu’à 3 statistiques ou trophées
            ci-dessous, ou laisse la sélection automatique.
          </p>
        ) : (
          <div className="divide-y divide-hairline border-y border-hairline">
            {selectedResolved.map((item, idx) => (
              <div
                key={`${item.kind}:${item.id}`}
                className="flex items-center justify-between gap-2.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sage-soft font-mono-num text-xs font-bold text-sage">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs sm:text-sm font-semibold text-ink">
                        {item.title}
                      </p>
                      <span className="rounded-md bg-surface-elevated px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                        {item.badgeLabel}
                      </span>
                    </div>
                    <p className="truncate font-mono-num text-[11px] text-sage">
                      {item.value}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, idx - 1)}
                    className="rounded-lg border border-hairline bg-canvas p-1.5 text-ink-secondary transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    title="Monter"
                    aria-label={`Monter ${item.title}`}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === selectedResolved.length - 1}
                    onClick={() => handleMove(idx, idx + 1)}
                    className="rounded-lg border border-hairline bg-canvas p-1.5 text-ink-secondary transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    title="Descendre"
                    aria-label={`Descendre ${item.title}`}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle({ kind: item.kind, id: item.id })}
                    className="rounded-lg border border-hairline bg-canvas p-1.5 text-ink-secondary transition-colors hover:border-coral/35 hover:bg-coral-soft hover:text-coral cursor-pointer"
                    title="Retirer"
                    aria-label={`Retirer ${item.title}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sélecteur par onglets soulignés (Statistiques / Trophées) */}
      <div className="space-y-3">
        <div className="flex items-center gap-5 border-b border-hairline">
          <button
            type="button"
            onClick={() => setActiveTab('stat')}
            className={`relative pb-2.5 pt-1 font-display text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'stat' ? 'text-ink' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Statistiques ({statOptions.length})
            {activeTab === 'stat' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-copper"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('achievement')}
            className={`relative pb-2.5 pt-1 font-display text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'achievement' ? 'text-ink' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Trophées ({unlockedTrophiesCount}/{achievementOptions.length} débloqués)
            {activeTab === 'achievement' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-copper"
              />
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(activeTab === 'stat' ? statOptions : achievementOptions).map((opt) => {
            const candidate: FeaturedHighlight = { kind: opt.kind, id: opt.id };
            const selectedIdx = draft.findIndex((d) => isSameHighlight(d, candidate));
            const isSelected = selectedIdx >= 0;
            const disabled = !isSelected && isFull;
            const isLocked = opt.kind === 'achievement' && opt.unlocked === false;
            const Icon = ICON_MAP[opt.icon];

            return (
              <button
                key={`${opt.kind}:${opt.id}`}
                type="button"
                disabled={disabled}
                onClick={() => handleToggle(candidate)}
                className={`flex items-start justify-between gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                  isSelected
                    ? 'border-sage/45 bg-sage-soft/55'
                    : disabled
                      ? 'border-hairline/60 bg-canvas/30 opacity-45 cursor-not-allowed'
                      : isLocked
                        ? 'border-hairline bg-canvas/45 hover:border-hairline-strong cursor-pointer opacity-80'
                        : 'border-hairline bg-canvas/75 hover:border-hairline-strong cursor-pointer'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                      isSelected
                        ? 'border-sage/40 bg-sage-soft text-sage'
                        : isLocked
                          ? 'border-hairline bg-surface text-ink-muted'
                          : 'border-hairline bg-surface text-ink-secondary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-ink">
                        {opt.title}
                      </span>
                      {opt.kind === 'achievement' &&
                        (opt.unlocked ? (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-sage-soft px-1.5 py-0.5 text-[9px] font-semibold text-sage">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Débloqué
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-surface-elevated px-1.5 py-0.5 text-[9px] font-medium text-ink-muted">
                            <Lock className="h-2.5 w-2.5" />
                            Verrouillé
                          </span>
                        ))}
                    </div>
                    <p className="mt-0.5 font-mono-num text-[11px] font-semibold text-sage">
                      {opt.value}
                      {opt.kind === 'achievement' && opt.unlocked === false
                        ? ` (${opt.subtitle})`
                        : ''}
                    </p>
                    <p className="line-clamp-1 text-[10px] text-ink-muted">{opt.description}</p>
                  </div>
                </div>

                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                    isSelected
                      ? 'border-sage bg-sage text-canvas'
                      : 'border-hairline-strong bg-surface text-ink-muted'
                  }`}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bouton d'enregistrement */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
        <div className="min-h-5">
          {feedback ? (
            <p
              className={`text-xs ${
                feedback.type === 'ok' ? 'text-sage' : 'text-coral'
              }`}
            >
              {feedback.text}
            </p>
          ) : isFull ? (
            <p className="text-[11px] text-ink-muted">
              Maximum atteint (3/3). Retire un élément pour en choisir un autre.
            </p>
          ) : (
            <p className="text-[11px] text-ink-muted">
              Tu peux encore sélectionner {MAX_FEATURED_HIGHLIGHTS - draft.length} élément
              {MAX_FEATURED_HIGHLIGHTS - draft.length > 1 ? 's' : ''}.
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={saving || !hasChanges}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 font-display text-xs sm:text-sm font-bold text-canvas transition-colors hover:bg-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Enregistrement...' : 'Enregistrer la vitrine'}
        </button>
      </div>
    </section>
  );
}
