import { useEffect, useRef, useState } from 'react';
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
import { dataService } from '../services/dataService';
import { ConfirmModal } from './ConfirmModal';

function isStoragePhotoPath(path: string | null | undefined): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed) return false;
  return (
    !trimmed.startsWith('data:') &&
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('blob:')
  );
}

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
  const [refreshedUrls, setRefreshedUrls] = useState<Record<string, string>>({});
  const attemptedRefreshRef = useRef<Set<string>>(new Set());

  const resolvePhotoSrc = (log: ProgressLog) =>
    (log.photo_path ? refreshedUrls[log.photo_path] : undefined) ||
    log.photo_url ||
    log.photo_path ||
    '';

  const handleImageError = (photoPath: string | null | undefined) => {
    if (!isStoragePhotoPath(photoPath)) return;
    if (attemptedRefreshRef.current.has(photoPath)) return;
    attemptedRefreshRef.current.add(photoPath);

    void dataService
      .refreshSignedPhotoUrl(photoPath)
      .then((freshUrl) => {
        if (!freshUrl) return;
        setRefreshedUrls((prev) => ({ ...prev, [photoPath]: freshUrl }));
      })
      .catch(() => {
        // Échec silencieux sans boucle infinie
      });
  };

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full overflow-hidden rounded-xl border border-hairline-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2.5 bg-surface">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-canvas border border-hairline px-2 py-0.5 font-mono-num text-xs font-semibold text-ink">
              {currentIndex + 1} / {photos.length}
            </span>
            {activeLog.slot_index && (
              <span className="rounded-md bg-sage-soft border border-sage/35 px-2 py-0.5 font-mono-num text-xs font-bold text-sage">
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
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    playing
                      ? 'border-copper/45 bg-copper-soft text-copper'
                      : 'border-sage/35 bg-sage-soft text-sage hover:bg-sage/20'
                  }`}
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  {playing ? 'Pause' : 'Timelapse'}
                </button>
                <div className="hidden sm:inline-flex items-center rounded-lg border border-hairline bg-canvas p-0.5">
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.ms}
                      type="button"
                      onClick={() => setSpeedMs(opt.ms)}
                      className={`rounded-md px-2 py-1 font-mono-num text-[11px] font-medium transition-colors cursor-pointer ${
                        speedMs === opt.ms
                          ? 'bg-surface-elevated text-ink'
                          : 'text-ink-muted hover:text-ink-secondary'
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
              className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main Image + Prev/Next */}
        <div className="relative bg-canvas flex items-center justify-center">
          <img
            src={resolvePhotoSrc(activeLog)}
            alt={activeLog.note || 'Photo souvenir'}
            onError={() => handleImageError(activeLog.photo_path)}
            className="max-h-[62vh] w-full object-contain select-none"
          />

          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Photo précédente"
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg border border-hairline-strong bg-surface/85 p-2 text-ink hover:bg-surface-elevated backdrop-blur-xs transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Photo suivante"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg border border-hairline-strong bg-surface/85 p-2 text-ink hover:bg-surface-elevated backdrop-blur-xs transition-colors cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Caption & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-hairline">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">
              {activeLog.note || `Photo H${activeLog.slot_index || ''}`}
            </p>
            <p className="text-xs text-ink-secondary">
              Postée par {getParticipantName(participants, activeLog.user_id)} ·{' '}
              {formatRelativeTime(activeLog.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={resolvePhotoSrc(activeLog) || '#'}
              download={`rushdefis-h${activeLog.slot_index || 'photo'}.webp`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover transition-colors"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-coral/35 bg-coral-soft px-3 py-2 text-xs font-semibold text-coral hover:bg-coral/20 transition-colors cursor-pointer"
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
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-hairline bg-canvas px-4 py-2.5">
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
                  className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-all cursor-pointer ${
                    selected
                      ? 'border-sage scale-105'
                      : 'border-hairline opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={resolvePhotoSrc(photo)}
                    alt={photo.note || 'Miniature'}
                    onError={() => handleImageError(photo.photo_path)}
                    className="h-full w-full object-cover"
                  />
                  {photo.slot_index && (
                    <span className="absolute bottom-0.5 right-0.5 rounded bg-canvas/85 px-1 font-mono-num text-[9px] font-bold text-sage">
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
