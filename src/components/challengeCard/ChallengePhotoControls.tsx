import { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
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
  onBusyChange: (busy: boolean) => void;
  onLog: (params: ChallengeLogParams) => Promise<void>;
}

export function ChallengePhotoControls({
  session,
  challenge,
  logs,
  nowMs,
  disabled,
  busy,
  onBusyChange,
  onLog,
}: ChallengePhotoControlsProps) {
  const [photoNote, setPhotoNote] = useState('');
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
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erreur lors du traitement de la photo.');
    } finally {
      onBusyChange(false);
    }
  };

  return (
    <div className="space-y-3">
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
              className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-semibold border transition-colors cursor-pointer ${
                filled
                  ? 'border-sage/35 bg-sage-soft text-sage'
                  : isCurrent
                    ? 'border-copper/55 bg-copper-soft text-copper'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              } ${isSelected ? 'ring-1 ring-ink' : ''}`}
            >
              H{slot} {filled ? '✓' : ''}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <textarea
          rows={2}
          maxLength={160}
          value={photoNote}
          onChange={(e) => setPhotoNote(e.target.value)}
          placeholder={`Légende pour H${selectedSlot} (optionnel)...`}
          aria-label={`Légende pour H${selectedSlot} (optionnel)`}
          className="w-full min-h-[52px] resize-none rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm sm:text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none sm:flex-1"
        />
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
          className="inline-flex min-h-11 sm:h-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-ink px-4 font-display text-xs font-bold text-canvas hover:opacity-90 disabled:opacity-45 cursor-pointer"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          Photo H{selectedSlot}
        </button>
      </div>
      {photoError && <p className="text-xs text-coral">{photoError}</p>}
    </div>
  );
}
