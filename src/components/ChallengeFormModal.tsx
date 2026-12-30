import { useState } from 'react';
import { Camera, CheckSquare, Hash, Loader2, Timer, X } from 'lucide-react';
import type {
  Challenge,
  ChallengeScope,
  ChallengeType,
  CreateChallengeDraft,
  SessionMode,
} from '../types';

interface ChallengeFormModalProps {
  open: boolean;
  mode: SessionMode;
  sessionDurationSeconds: number;
  initialChallenge?: Challenge | null;
  onClose: () => void;
  onSubmit: (draft: CreateChallengeDraft) => Promise<void>;
}

const TYPE_OPTIONS: { value: ChallengeType; label: string; icon: typeof CheckSquare }[] = [
  { value: 'counter', label: 'Compteur', icon: Hash },
  { value: 'timer', label: 'Chrono', icon: Timer },
  { value: 'boolean', label: 'Validation', icon: CheckSquare },
  { value: 'photo_periodic', label: 'Photo / h', icon: Camera },
];

export function ChallengeFormModal({
  open,
  mode,
  sessionDurationSeconds,
  initialChallenge,
  onClose,
  onSubmit,
}: ChallengeFormModalProps) {
  const defaultHours = Math.max(1, Math.round(sessionDurationSeconds / 3600));
  const isEditing = Boolean(initialChallenge);

  const [title, setTitle] = useState(() => initialChallenge?.title ?? '');
  const [category, setCategory] = useState<'sport' | 'gaming' | 'fun' | 'other'>(
    () => initialChallenge?.category ?? 'sport',
  );
  const [scope, setScope] = useState<ChallengeScope>(() => initialChallenge?.scope ?? 'individual');
  const [type, setType] = useState<ChallengeType>(() => initialChallenge?.type ?? 'counter');
  const [target, setTarget] = useState(() => {
    if (!initialChallenge) return 100;
    if (initialChallenge.type === 'timer') {
      return Math.max(1, Math.round(initialChallenge.target_value / 60));
    }
    return Math.max(1, initialChallenge.target_value);
  });
  const [unit, setUnit] = useState(() => initialChallenge?.unit ?? 'pompes');
  const [quickSteps, setQuickSteps] = useState(() =>
    initialChallenge?.quick_steps?.length
      ? initialChallenge.quick_steps.join(', ')
      : '5, 10, 20, 50',
  );
  const [points, setPoints] = useState(() => initialChallenge?.points ?? 100);
  const [intervalMinutes, setIntervalMinutes] = useState(
    () => initialChallenge?.interval_minutes ?? 60,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleTypeChange = (next: ChallengeType) => {
    setType(next);
    if (next === 'timer') {
      setTarget((curr) => (type === 'timer' ? curr : 15));
      setUnit('min');
    } else if (next === 'photo_periodic') {
      setTarget(defaultHours);
      setUnit('photos');
      setScope('collective');
      setIntervalMinutes(60);
    } else if (next === 'counter') {
      setTarget((curr) => (type === 'counter' ? curr : 100));
      setUnit((curr) => (curr && curr !== 'min' && curr !== 'photos' ? curr : 'reps'));
    } else {
      setTarget(1);
      setUnit('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Indique un titre pour ce défi.');
      return;
    }

    const parsedSteps = quickSteps
      .split(/[,;\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const draft: CreateChallengeDraft = {
      id: initialChallenge?.id,
      title: title.trim(),
      category,
      scope,
      type,
      target_value:
        type === 'boolean'
          ? 1
          : type === 'timer'
            ? Math.max(1, target) * 60
            : Math.max(1, target),
      unit:
        type === 'boolean'
          ? ''
          : type === 'timer'
            ? 'min'
            : type === 'photo_periodic'
              ? 'photos'
              : unit.trim(),
      quick_steps:
        type === 'counter'
          ? parsedSteps.length > 0
            ? parsedSteps
            : [1, 5, 10, 25]
          : type === 'timer'
            ? [30, 60, 120]
            : [1],
      points: Math.max(10, Number(points) || 100),
      interval_minutes:
        type === 'photo_periodic' ? Math.max(5, Number(intervalMinutes) || 60) : null,
    };

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du défi.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-100">
              {isEditing ? 'Modifier le défi' : 'Nouveau défi'}
            </h2>
            <p className="text-xs text-zinc-400">
              {isEditing
                ? 'Ajuste les paramètres du défi en direct.'
                : 'Choisis un compteur, un chrono, une validation ou un suivi photo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {/* Type selector */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Type de défi
            </label>
            <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TYPE_OPTIONS.map(({ value, label, icon: Icon }) => {
                const active = type === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => handleTypeChange(value)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Titre */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Titre
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'timer'
                  ? 'Ex : 15 min gainage'
                  : type === 'photo_periodic'
                    ? 'Ex : 1 photo / heure'
                    : type === 'boolean'
                      ? 'Ex : Finir Minecraft'
                      : 'Ex : 300 abdos, 10 wins Bedwars...'
              }
              autoFocus
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          {/* Scope + Category */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Portée
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as ChallengeScope)}
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="individual">Par personne</option>
                <option value="collective">Collectif</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Catégorie
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'sport' | 'gaming' | 'fun' | 'other')
                }
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="sport">Sport</option>
                <option value="gaming">Gaming</option>
                <option value="fun">Fun / Photo</option>
                <option value="other">Autre</option>
              </select>
            </div>
          </div>

          {/* Type-specific fields */}
          {type !== 'boolean' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  {type === 'timer'
                    ? 'Objectif (minutes)'
                    : type === 'photo_periodic'
                      ? 'Nombre de photos'
                      : 'Objectif'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={target}
                  onChange={(e) => setTarget(Math.max(1, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 font-mono-num text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                />
              </div>

              {type === 'counter' && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Unité
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pompes, wins, km..."
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              )}

              {type === 'photo_periodic' && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Intervalle (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={intervalMinutes}
                    onChange={(e) => setIntervalMinutes(Math.max(5, Number(e.target.value)))}
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 font-mono-num text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {type === 'counter' && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Boutons rapides (séparés par des virgules)
              </label>
              <input
                type="text"
                value={quickSteps}
                onChange={(e) => setQuickSteps(e.target.value)}
                placeholder="5, 10, 20, 50"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono-num text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          )}

          {mode !== 'coop' && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Points attribués
              </label>
              <input
                type="number"
                min={10}
                step={10}
                value={points}
                onChange={(e) => setPoints(Math.max(10, Number(e.target.value)))}
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono-num text-sm text-amber-300 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEditing ? 'Enregistrer' : 'Ajouter le défi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
