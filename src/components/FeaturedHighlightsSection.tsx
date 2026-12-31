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
    card: 'border-sky-400/45 bg-gradient-to-br from-sky-500/15 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
    badge: 'bg-sky-400/20 text-sky-200 border-sky-400/30',
    value: 'text-sky-300',
  },
  gold: {
    card: 'border-amber-400/45 bg-gradient-to-br from-amber-500/15 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    badge: 'bg-amber-400/20 text-amber-200 border-amber-400/30',
    value: 'text-amber-300',
  },
  silver: {
    card: 'border-zinc-400/40 bg-gradient-to-br from-zinc-400/15 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-zinc-400/40 bg-zinc-400/15 text-zinc-200',
    badge: 'bg-zinc-500/25 text-zinc-200 border-zinc-400/30',
    value: 'text-zinc-100',
  },
  bronze: {
    card: 'border-amber-700/50 bg-gradient-to-br from-amber-800/20 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-amber-700/45 bg-amber-800/25 text-amber-300',
    badge: 'bg-amber-800/30 text-amber-200 border-amber-700/40',
    value: 'text-amber-300',
  },
};

const STAT_SLOT_STYLES = [
  {
    card: 'border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    value: 'text-emerald-300',
  },
  {
    card: 'border-indigo-500/40 bg-gradient-to-br from-indigo-500/15 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-indigo-500/35 bg-indigo-500/15 text-indigo-300',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    value: 'text-indigo-300',
  },
  {
    card: 'border-amber-500/35 bg-gradient-to-br from-amber-500/12 via-zinc-900/90 to-zinc-950',
    iconBox: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    value: 'text-amber-300',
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
          : 'rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 sm:p-5 space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-zinc-100">
            <Sparkles className="h-4 w-4 text-amber-400" />
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
        </div>
        {isDefault && (
          <span className="rounded-full border border-zinc-700/80 bg-zinc-950/80 px-2.5 py-0.5 text-[10px] font-medium text-zinc-400">
            Sélection auto
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/50 px-4 py-6 text-center text-xs text-zinc-500">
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
                      card: 'border-zinc-800 bg-zinc-950/80',
                      iconBox: 'border-zinc-800 bg-zinc-900 text-zinc-400',
                      badge: 'bg-zinc-800/80 text-zinc-400 border-zinc-700/80',
                      value: 'text-zinc-300',
                    }
                  : TIER_CARD_STYLES[item.tier]
                : STAT_SLOT_STYLES[idx % STAT_SLOT_STYLES.length];

            return (
              <div
                key={`${item.kind}:${item.id}`}
                className={`relative overflow-hidden rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${style.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${style.iconBox}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                    >
                      {item.kind === 'achievement' &&
                        (item.unlocked ? (
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        ) : (
                          <Lock className="h-2.5 w-2.5" />
                        ))}
                      {item.badgeLabel}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-zinc-500">
                      #{idx + 1}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-300">{item.title}</p>
                  <p className={`font-mono-num text-xl sm:text-2xl font-bold leading-tight ${style.value}`}>
                    {item.value}
                  </p>
                  <p className="line-clamp-2 text-[11px] leading-snug text-zinc-400 first-letter:uppercase">
                    {item.subtitle}
                  </p>
                </div>

                {item.kind === 'achievement' && item.unlocked === false && typeof item.progressPct === 'number' && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-zinc-400 transition-all"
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
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 text-sm sm:text-base font-semibold text-zinc-100">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Vitrine sur ton profil ami (3 max)
          </h3>
          <p className="mt-0.5 text-xs text-zinc-400">
            Choisis jusqu’à 3 statistiques ou trophées à mettre en avant lorsque tes amis visitent
            ton profil.
          </p>
        </div>

        <Link
          to={`/friends/${encodeURIComponent(profile.id)}`}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20 shrink-0 transition-colors"
        >
          <Eye className="h-3.5 w-3.5" />
          Voir mon aperçu public
        </Link>
      </div>

      {/* Aperçu en direct */}
      <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5 sm:p-4">
        {loadingStats ? (
          <p className="py-4 text-center text-xs text-zinc-500">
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
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Éléments sélectionnés ({draft.length} / {MAX_FEATURED_HIGHLIGHTS})
          </span>
          <button
            type="button"
            onClick={handleApplyAuto}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            <Wand2 className="h-3 w-3" />
            Suggestions auto
          </button>
        </div>

        {selectedResolved.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-3.5 py-3 text-xs text-zinc-500">
            Aucun élément choisi manuellement. Sélectionne jusqu’à 3 statistiques ou trophées
            ci-dessous, ou laisse la sélection automatique.
          </p>
        ) : (
          <div className="space-y-2">
            {selectedResolved.map((item, idx) => (
              <div
                key={`${item.kind}:${item.id}`}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 font-mono-num text-xs font-bold text-emerald-300">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs sm:text-sm font-semibold text-zinc-100">
                        {item.title}
                      </p>
                      <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                        {item.badgeLabel}
                      </span>
                    </div>
                    <p className="truncate font-mono-num text-[11px] text-emerald-400">
                      {item.value}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, idx - 1)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    title="Monter"
                    aria-label={`Monter ${item.title}`}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === selectedResolved.length - 1}
                    onClick={() => handleMove(idx, idx + 1)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    title="Descendre"
                    aria-label={`Descendre ${item.title}`}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle({ kind: item.kind, id: item.id })}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 cursor-pointer"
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

      {/* Sélecteur par onglets (Statistiques / Trophées) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('stat')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'stat'
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Statistiques ({statOptions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('achievement')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'achievement'
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Trophées ({unlockedTrophiesCount}/{achievementOptions.length} débloqués)
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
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
                className={`flex items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition-all ${
                  isSelected
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : disabled
                      ? 'border-zinc-800/60 bg-zinc-950/30 opacity-45 cursor-not-allowed'
                      : isLocked
                        ? 'border-zinc-800/70 bg-zinc-950/50 hover:border-zinc-700 cursor-pointer opacity-80'
                        : 'border-zinc-800 bg-zinc-950/75 hover:border-zinc-700 cursor-pointer'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      isSelected
                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : isLocked
                          ? 'border-zinc-800 bg-zinc-900 text-zinc-500'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-zinc-100">
                        {opt.title}
                      </span>
                      {opt.kind === 'achievement' &&
                        (opt.unlocked ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Débloqué
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-medium text-zinc-400">
                            <Lock className="h-2.5 w-2.5" />
                            Verrouillé
                          </span>
                        ))}
                    </div>
                    <p className="mt-0.5 font-mono-num text-[11px] font-semibold text-emerald-400">
                      {opt.value}
                      {opt.kind === 'achievement' && opt.unlocked === false
                        ? ` (${opt.subtitle})`
                        : ''}
                    </p>
                    <p className="line-clamp-1 text-[10px] text-zinc-500">{opt.description}</p>
                  </div>
                </div>

                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                    isSelected
                      ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
        <div className="min-h-5">
          {feedback ? (
            <p
              className={`text-xs ${
                feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {feedback.text}
            </p>
          ) : isFull ? (
            <p className="text-[11px] text-zinc-500">
              Maximum atteint (3/3). Retire un élément pour en choisir un autre.
            </p>
          ) : (
            <p className="text-[11px] text-zinc-500">
              Tu peux encore sélectionner {MAX_FEATURED_HIGHLIGHTS - draft.length} élément
              {MAX_FEATURED_HIGHLIGHTS - draft.length > 1 ? 's' : ''}.
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={saving || !hasChanges}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Enregistrement...' : 'Enregistrer la vitrine'}
        </button>
      </div>
    </section>
  );
}
