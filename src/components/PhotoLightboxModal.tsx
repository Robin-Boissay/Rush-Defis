import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import type { ProgressLog, SessionParticipant } from '../types';
import { getParticipantName } from '../lib/stats';
import { formatRelativeTime } from '../lib/format';
import { ConfirmModal } from './ConfirmModal';

interface PhotoLightboxModalProps {
  photos: ProgressLog[];
  currentPhotoId: string | null;
  autoplay?: boolean;
  participants: SessionParticipant[];
  currentUserId: string;
  isHost: boolean;
  canDelete: boolean;
  onSelectPhoto: (log: ProgressLog) => void;
  onClose: () => void;
  onDeletePhoto: (log: ProgressLog) => Promise<void>;
}

const SPEED_OPTIONS = [
  { label: '1,5s', ms: 1500 },
  { label: '3s', ms: 3000 },
  { label: '5s', ms: 5000 },
] as const;

export function PhotoLightboxModal({
  photos,
  currentPhotoId,
  autoplay = false,
  participants,
  currentUserId,
  isHost,
  canDelete,
  onSelectPhoto,
  onClose,
  onDeletePhoto,
}: PhotoLightboxModalProps) {
  const [playing, setPlaying] = useState(autoplay);
  const [speedMs, setSpeedMs] = useState<number>(3000);
  const [deleteTarget, setDeleteTarget] = useState<ProgressLog | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isOpen = currentPhotoId !== null;
  const currentIndex = currentPhotoId
    ? photos.findIndex((p) => p.id === currentPhotoId)
    : -1;
  const activeLog = currentIndex >= 0 ? photos[currentIndex] : null;
  const hasMultiple = photos.length > 1;

  useEffect(() => {
    setPlaying(autoplay);
  }, [autoplay, isOpen]);

  // Lecture automatique du timelapse
  useEffect(() => {
    if (!activeLog || !playing || !hasMultiple) return;
    const id = setInterval(() => {
      const nextIdx = (currentIndex + 1) % photos.length;
      onSelectPhoto(photos[nextIdx]);
    }, speedMs);
    return () => clearInterval(id);
  }, [activeLog, playing, hasMultiple, currentIndex, photos, speedMs, onSelectPhoto]);

  // Raccourcis clavier (Échap, ←, →, Espace)
  useEffect(() => {
    if (!activeLog || deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        setPlaying(false);
        const prevIdx = (currentIndex - 1 + photos.length) % photos.length;
        onSelectPhoto(photos[prevIdx]);
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        setPlaying(false);
        const nextIdx = (currentIndex + 1) % photos.length;
        onSelectPhoto(photos[nextIdx]);
      } else if (e.key === ' ' && hasMultiple) {
        e.preventDefault();
        setPlaying((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLog, deleteTarget, hasMultiple, currentIndex, photos, onSelectPhoto, onClose]);

  if (!activeLog) return null;

  const canDeleteActive = canDelete && (activeLog.user_id === currentUserId || isHost);
  const goPrev = () => {
    if (!hasMultiple) return;
    setPlaying(false);
    const prevIdx = (currentIndex - 1 + photos.length) % photos.length;
    onSelectPhoto(photos[prevIdx]);
  };
  const goNext = () => {
    if (!hasMultiple) return;
    setPlaying(false);
    const nextIdx = (currentIndex + 1) % photos.length;
    onSelectPhoto(photos[nextIdx]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visionneuse photo souvenir"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-2.5 bg-zinc-950/90">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-zinc-900 border border-zinc-800 px-2 py-0.5 font-mono-num text-xs font-semibold text-zinc-200">
              {currentIndex + 1} / {photos.length}
            </span>
            {activeLog.slot_index && (
              <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono-num text-xs font-bold text-emerald-300">
                Heure {activeLog.slot_index}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={() => setPlaying((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    playing
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  {playing ? 'Pause' : 'Timelapse'}
                </button>
                <div className="hidden sm:inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.ms}
                      type="button"
                      onClick={() => setSpeedMs(opt.ms)}
                      className={`rounded-lg px-2 py-1 font-mono-num text-[11px] font-medium cursor-pointer ${
                        speedMs === opt.ms
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la visionneuse"
              className="rounded-xl p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main Image + Prev/Next */}
        <div className="relative bg-black flex items-center justify-center">
          <img
            src={activeLog.photo_url || activeLog.photo_path || ''}
            alt={activeLog.note || 'Photo souvenir'}
            className="max-h-[62vh] w-full object-contain select-none"
          />

          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Photo précédente"
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-zinc-700/80 bg-zinc-950/75 p-2 text-zinc-100 hover:bg-zinc-900 backdrop-blur-sm cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Photo suivante"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-zinc-700/80 bg-zinc-950/75 p-2 text-zinc-100 hover:bg-zinc-900 backdrop-blur-sm cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Caption & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-zinc-800">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-100">
              {activeLog.note || `Photo H${activeLog.slot_index || ''}`}
            </p>
            <p className="text-xs text-zinc-400">
              Postée par {getParticipantName(participants, activeLog.user_id)} ·{' '}
              {formatRelativeTime(activeLog.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={activeLog.photo_url || activeLog.photo_path || '#'}
              download={`rushdefis-h${activeLog.slot_index || 'photo'}.webp`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
            >
              <Download className="h-3.5 w-3.5" />
              Télécharger
            </a>
            {canDeleteActive && (
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setDeleteTarget(activeLog);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                title="Supprimer cette photo"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Supprimer
              </button>
            )}
          </div>
        </div>

        {/* Filmstrip thumbnails */}
        {hasMultiple && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-zinc-800/80 bg-zinc-950 px-4 py-2.5">
            {photos.map((photo) => {
              const selected = photo.id === activeLog.id;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    onSelectPhoto(photo);
                  }}
                  className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-all cursor-pointer ${
                    selected
                      ? 'border-emerald-400 scale-105'
                      : 'border-zinc-800 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photo.photo_url || photo.photo_path || ''}
                    alt={photo.note || 'Miniature'}
                    className="h-full w-full object-cover"
                  />
                  {photo.slot_index && (
                    <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono-num text-[9px] font-bold text-emerald-300">
                      H{photo.slot_index}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Supprimer cette photo ?"
        description="Cette photo sera retirée de la galerie et du créneau horaire associé."
        confirmLabel="Supprimer"
        variant="danger"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            const deletedId = deleteTarget.id;
            await onDeletePhoto(deleteTarget);
            setDeleteTarget(null);
            const remaining = photos.filter((p) => p.id !== deletedId);
            if (remaining.length === 0) {
              onClose();
            } else {
              onSelectPhoto(remaining[Math.min(currentIndex, remaining.length - 1)]);
            }
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
