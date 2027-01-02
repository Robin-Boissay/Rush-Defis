import { useEffect, useState } from 'react';
import { Clock, Plus, Save, X } from 'lucide-react';
import type { Session } from '../types';
import { getSessionElapsedSeconds, isTimeRaceSession } from '../lib/stats';
import { formatHumanDuration } from '../lib/format';

interface SessionSettingsModalProps {
  open: boolean;
  session: Session;
  onClose: () => void;
  onSave: (updates: {
    title: string;
    description: string | null;
    duration_seconds: number;
  }) => Promise<void>;
}

const QUICK_EXTEND_OPTIONS = [
  { label: '+15 min', seconds: 15 * 60 },
  { label: '+30 min', seconds: 30 * 60 },
  { label: '+1h', seconds: 3600 },
  { label: '+2h', seconds: 2 * 3600 },
];

export function SessionSettingsModal({
  open,
  session,
  onClose,
  onSave,
}: SessionSettingsModalProps) {
  const isTimeRace = isTimeRaceSession(session);
  const [title, setTitle] = useState(session.title);
  const [description, setDescription] = useState(session.description || '');
  const [hours, setHours] = useState(Math.floor(session.duration_seconds / 3600));
  const [minutes, setMinutes] = useState(Math.floor((session.duration_seconds % 3600) / 60));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const elapsedSeconds = getSessionElapsedSeconds(session);
  const draftDurationSeconds = Math.max(0, hours) * 3600 + Math.max(0, minutes) * 60;
  const isUnlimited = isTimeRace && draftDurationSeconds === 0;

  const handleQuickExtend = (extraSeconds: number) => {
    const base = draftDurationSeconds === 0 ? elapsedSeconds : draftDurationSeconds;
    const total = Math.min(72 * 3600, base + extraSeconds);
    setHours(Math.floor(total / 3600));
    setMinutes(Math.floor((total % 3600) / 60));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Indique un titre pour la session.');
      return;
    }
    if (!(isTimeRace && draftDurationSeconds === 0) && draftDurationSeconds < 60) {
      setError('La durée doit être d’au moins 1 minute.');
      return;
    }
    if (session.status !== 'waiting' && draftDurationSeconds > 0 && draftDurationSeconds < elapsedSeconds) {
      setError(
        `La durée doit être au moins égale au temps déjà écoulé (${formatHumanDuration(elapsedSeconds)}).`,
      );
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim() || null,
        duration_seconds: draftDurationSeconds,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paramètres de la session"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-hairline-strong bg-surface p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink">
              Paramètres de la session
            </h2>
            <p className="text-xs text-ink-secondary">
              {isTimeRace
                ? 'Modifie le titre, la description ou la limite de temps optionnelle.'
                : 'Modifie le titre, la description ou prolonge le chrono en direct.'}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Titre
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-ink/45 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Description (optionnel)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={240}
              placeholder="Règles maison, gages, notes..."
              className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                {isTimeRace ? 'Limite de temps (0 = sans limite)' : 'Durée totale du chrono'}
              </label>
              {session.status !== 'waiting' && (
                <span className="font-mono-num text-[11px] text-ink-muted">
                  Écoulé : {formatHumanDuration(elapsedSeconds)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Clock className="h-4 w-4 text-sage shrink-0" />
              <input
                type="number"
                min={0}
                max={72}
                value={hours}
                onChange={(e) => {
                  setHours(Math.max(0, Math.min(72, Number(e.target.value) || 0)));
                  setError(null);
                }}
                aria-label="Heures"
                className="w-20 rounded-lg border border-hairline bg-canvas px-3 py-2 text-center font-mono-num text-sm text-ink focus:border-ink/45 focus:outline-none"
              />
              <span className="text-xs text-ink-secondary">h</span>
              <input
                type="number"
                min={0}
                max={59}
                value={minutes}
                onChange={(e) => {
                  setMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)));
                  setError(null);
                }}
                aria-label="Minutes"
                className="w-20 rounded-lg border border-hairline bg-canvas px-3 py-2 text-center font-mono-num text-sm text-ink focus:border-ink/45 focus:outline-none"
              />
              <span className="text-xs text-ink-secondary">min</span>
              {isTimeRace && (
                <button
                  type="button"
                  onClick={() => {
                    setHours(0);
                    setMinutes(0);
                    setError(null);
                  }}
                  className={`rounded-md border px-2.5 py-1.5 font-mono-num text-[11px] font-semibold transition-colors cursor-pointer ${
                    isUnlimited
                      ? 'border-sage/45 bg-sage-soft text-sage'
                      : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                  }`}
                >
                  Sans limite
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-ink-muted mr-1">Prolonger :</span>
              {QUICK_EXTEND_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => handleQuickExtend(opt.seconds)}
                  className="inline-flex items-center gap-0.5 rounded-md border border-hairline bg-canvas px-2.5 py-1 font-mono-num text-[11px] font-semibold text-sage hover:border-sage/35 hover:bg-sage-soft transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  {opt.label.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-coral/35 bg-coral-soft px-3 py-2 text-xs text-coral">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-hairline-strong bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 font-display text-xs font-bold text-canvas hover:bg-white disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>
  );
}
