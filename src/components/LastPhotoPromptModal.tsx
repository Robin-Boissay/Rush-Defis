import { useId, useRef, useState } from 'react';
import { Camera, CheckCircle2, Flag, Loader2 } from 'lucide-react';
import type { LastPhotoOpportunity } from '../lib/stats';
import { compressPhoto, type CompressedImage } from '../lib/imageCompression';

export interface LastPhotoPromptModalProps {
  open: boolean;
  opportunity: LastPhotoOpportunity;
  onTakeLastPhoto: (params: { compressedPhoto: CompressedImage; note: string }) => Promise<void>;
  onCompleteNow: () => Promise<void>;
}

export function LastPhotoPromptModal({
  open,
  opportunity,
  onTakeLastPhoto,
  onCompleteNow,
}: LastPhotoPromptModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const noteId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [note, setNote] = useState('');
  const [submittingPhoto, setSubmittingPhoto] = useState(false);
  const [completingNow, setCompletingNow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const busy = submittingPhoto || completingNow;
  const { challenge, nextSlot, filledCount, totalSlots } = opportunity;
  const photoPct = Math.min(100, Math.round((filledCount / Math.max(1, totalSlots)) * 100));

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;

    setSubmittingPhoto(true);
    setError(null);
    try {
      const compressedPhoto = await compressPhoto(file);
      await onTakeLastPhoto({ compressedPhoto, note });
      setNote('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer la dernière photo. Réessaie ou termine maintenant.',
      );
    } finally {
      setSubmittingPhoto(false);
    }
  };

  const handleCompleteNow = async () => {
    if (busy) return;
    setCompletingNow(true);
    setError(null);
    try {
      await onCompleteNow();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de clôturer la session pour le moment.',
      );
    } finally {
      setCompletingNow(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="animate-home-enter w-full max-w-md rounded-xl border border-hairline-strong bg-surface p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sage/35 bg-sage-soft text-sage">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-sage">
              100 % · Dernière photo avant clôture
            </p>
            <h2
              id={titleId}
              className="mt-0.5 font-display text-lg sm:text-xl font-extrabold tracking-tight text-ink"
            >
              Tous les défis sont terminés !
            </h2>
            <p id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Bravo à toute l’équipe ! Il reste de la place sur{' '}
              <strong className="font-semibold text-ink">{challenge.title}</strong> avant de
              clôturer définitivement la session.
            </p>
          </div>
        </div>

        {/* Synthèse du créneau photo disponible */}
        <div className="mt-4 rounded-lg border border-hairline bg-canvas px-3.5 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <Camera className="h-3.5 w-3.5 text-copper shrink-0" />
              <span className="truncate">{challenge.title}</span>
            </span>
            <span className="shrink-0 rounded border border-copper/45 bg-copper-soft px-2 py-0.5 font-mono-num text-[11px] font-semibold text-copper">
              Créneau H{nextSlot}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 font-mono-num text-[11px] text-ink-muted">
            <span>
              {filledCount}/{totalSlots} photo{filledCount > 1 ? 's' : ''} prise
              {filledCount > 1 ? 's' : ''}
            </span>
            <span>{photoPct}%</span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
            <div
              className="h-full rounded-full bg-sage transition-all duration-300"
              style={{ width: `${photoPct}%` }}
            />
          </div>
        </div>

        {/* Champ légende optionnel confortable sur mobile */}
        <div className="mt-4 space-y-1.5">
          <label
            htmlFor={noteId}
            className="block font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted"
          >
            Légende (optionnel)
          </label>
          <textarea
            id={noteId}
            rows={2}
            maxLength={160}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
            placeholder={`Ex : Photo souvenir finale (H${nextSlot})...`}
            className="w-full min-h-[56px] resize-none rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none disabled:opacity-50"
          />
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-coral">
            {error}
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 font-display text-sm font-bold text-canvas transition-colors hover:bg-white disabled:opacity-50 cursor-pointer"
          >
            {submittingPhoto ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            {submittingPhoto
              ? 'Enregistrement de la photo...'
              : `Prendre une dernière photo (H${nextSlot})`}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCompleteNow()}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
          >
            {completingNow ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Flag className="h-4 w-4 text-ink-secondary" />
            )}
            {completingNow ? 'Clôture en cours...' : 'Terminer maintenant'}
          </button>
        </div>
      </div>
    </div>
  );
}
