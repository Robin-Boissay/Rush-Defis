import { useRef, useState, type ReactNode } from 'react';
import { Camera, ChevronDown, Loader2, Undo2 } from 'lucide-react';
import type { Challenge, ProgressLog, Session } from '../../types';
import { compressPhoto } from '../../lib/imageCompression';
import { getCurrentPhotoSlot } from '../../lib/stats';
import type { ChallengeLogParams } from './types';

interface ChallengePhotoControlsProps {
  session: Session;
  challenge: Challenge;
  logs: ProgressLog[];
  nowMs: number;
  disabled: boolean;
  busy: boolean;
  myLastLog: ProgressLog | undefined;
  detailsMeta: ReactNode;
  onBusyChange: (busy: boolean) => void;
  onLog: (params: ChallengeLogParams) => Promise<void>;
  onUndo: (log: ProgressLog) => Promise<void>;
}

export function ChallengePhotoControls({
  session,
  challenge,
  logs,
  nowMs,
  disabled,
  busy,
  myLastLog,
  detailsMeta,
  onBusyChange,
  onLog,
  onUndo,
}: ChallengePhotoControlsProps) {
  const [photoNote, setPhotoNote] = useState('');
  const [photoDetailsOpen, setPhotoDetailsOpen] = useState(false);
  const [selectedSlotOverride, setSelectedSlotOverride] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalSlots = Math.max(1, Math.min(100, Math.round(challenge.target_value)));
  const currentPhotoSlot = getCurrentPhotoSlot(session, challenge, nowMs);
  const selectedSlot = Math.max(1, Math.min(totalSlots, selectedSlotOverride ?? currentPhotoSlot));

  const filledSlots = new Set(
    logs
      .filter((l) => !l.deleted_at && l.challenge_id === challenge.id && l.slot_index !== null)
      .map((l) => l.slot_index!),
  );

  const isSelectedSlotFilled = filledSlots.has(selectedSlot);
  const isPhotoDetailsOpen = photoDetailsOpen || photoNote.trim().length > 0;

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled) return;
    onBusyChange(true);
    setPhotoError(null);
    try {
      const compressed = await compressPhoto(file);
      await onLog({
        challenge,
        deltaValue: 1,
        slotIndex: selectedSlot,
        note: photoNote.trim() || `Photo créneau H${selectedSlot}`,
        compressedPhoto: compressed,
      });
      setPhotoNote('');
      setSelectedSlotOverride(null);
      setPhotoDetailsOpen(false);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erreur lors du traitement de la photo.');
    } finally {
      onBusyChange(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePhotoFile(e)}
        className="hidden"
      />

      <button
        type="button"
        disabled={busy}
        onClick={() => fileInputRef.current?.click()}
        className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-display text-sm font-bold transition-all active:scale-[0.985] disabled:opacity-45 cursor-pointer ${
          isSelectedSlotFilled
            ? 'border border-sage/35 bg-sage-soft text-sage hover:bg-sage/20'
            : 'bg-ink text-canvas hover:opacity-90'
        }`}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        {isSelectedSlotFilled
          ? `Remplacer la photo H${selectedSlot}`
          : `Prendre la photo H${selectedSlot}`}
      </button>

      {photoError && <p className="text-xs text-coral">{photoError}</p>}

      {/* Barre secondaire : tiroir 1-tap + Annuler immédiat */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => setPhotoDetailsOpen((v) => !v)}
          aria-expanded={isPhotoDetailsOpen}
          className={`inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            isPhotoDetailsOpen
              ? 'bg-surface-elevated text-ink'
              : 'text-ink-muted hover:bg-surface-elevated/60 hover:text-ink-secondary'
          }`}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              isPhotoDetailsOpen ? 'rotate-180 text-copper' : ''
            }`}
          />
          <span className="truncate">Détails · créneau / note</span>
        </button>

        {myLastLog && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUndo(myLastLog)}
            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 text-xs font-medium text-ink-secondary hover:border-coral/40 hover:text-coral transition-colors cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            {myLastLog.slot_index !== null ? `Annuler H${myLastLog.slot_index}` : 'Annuler'}
          </button>
        )}
      </div>

      {/* Tiroir dépliable : sélecteur manuel des créneaux, note optionnelle et métadonnées */}
      {isPhotoDetailsOpen && (
        <div className="space-y-2.5 rounded-lg border border-hairline bg-canvas/70 p-2.5">
          <div className="space-y-1.5">
            <span className="block font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Créneaux
            </span>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: totalSlots }, (_, idx) => {
                const slot = idx + 1;
                const filled = filledSlots.has(slot);
                const isCurrent = slot === currentPhotoSlot && session.status === 'active';
                const isSelected = slot === selectedSlot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedSlotOverride(slot)}
                    className={`rounded-md border px-2.5 py-1 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                      filled
                        ? 'border-sage/35 bg-sage-soft text-sage'
                        : isCurrent
                          ? 'border-copper/55 bg-copper-soft text-copper'
                          : 'border-hairline bg-surface text-ink-muted hover:text-ink'
                    } ${isSelected ? 'ring-1 ring-ink' : ''}`}
                  >
                    H{slot} {filled ? '✓' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <textarea
            rows={2}
            maxLength={160}
            value={photoNote}
            onChange={(e) => setPhotoNote(e.target.value)}
            placeholder={`Légende pour H${selectedSlot} (optionnel)...`}
            aria-label={`Légende pour H${selectedSlot} (optionnel)`}
            className="w-full min-h-[52px] resize-none rounded-lg border border-hairline bg-surface px-3 py-2 text-sm sm:text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none"
          />

          {detailsMeta}
        </div>
      )}
    </div>
  );
}
