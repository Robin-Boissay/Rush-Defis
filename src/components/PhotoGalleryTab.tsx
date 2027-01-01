import { useRef, useState } from 'react';
import { Camera, Film, Filter, Plus } from 'lucide-react';
import type { Challenge, ProgressLog, Session, SessionParticipant } from '../types';
import { buildPhotoSlotTimeline, sortPhotosChronologically } from '../lib/photoTimeline';
import { getParticipantName } from '../lib/stats';
import { formatRelativeTime } from '../lib/format';
import { dataService } from '../services/dataService';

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

interface PhotoGalleryTabProps {
  session: Session;
  challenges: Challenge[];
  participants: SessionParticipant[];
  photoLogs: ProgressLog[];
  nowMs: number;
  canLogProgress: boolean;
  onOpenLightbox: (log: ProgressLog, autoplay?: boolean) => void;
  onGoToPhotoChallenge: (challengeTitle: string) => void;
}

export function PhotoGalleryTab({
  session,
  challenges,
  participants,
  photoLogs,
  nowMs,
  canLogProgress,
  onOpenLightbox,
  onGoToPhotoChallenge,
}: PhotoGalleryTabProps) {
  const [authorFilter, setAuthorFilter] = useState<string>('all');
  const [refreshedUrls, setRefreshedUrls] = useState<Record<string, string>>({});
  const attemptedRefreshRef = useRef<Set<string>>(new Set());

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

  const orderedPhotos = sortPhotosChronologically(photoLogs);
  const filteredPhotos =
    authorFilter === 'all'
      ? orderedPhotos
      : orderedPhotos.filter((p) => p.user_id === authorFilter);

  const photoChallenges = challenges.filter((c) => c.type === 'photo_periodic');
  const photographers = Array.from(new Set(orderedPhotos.map((p) => p.user_id)));

  return (
    <div className="space-y-5">
      {/* Timeline des créneaux photo (H1..HN) */}
      {photoChallenges.length > 0 && (
        <div className="space-y-3">
          {photoChallenges.map((ch) => {
            const timeline = buildPhotoSlotTimeline(session, ch, photoLogs, nowMs);
            const filledCount = timeline.filter((t) => t.status === 'filled').length;

            return (
              <div
                key={ch.id}
                className="rounded-xl border border-hairline bg-surface p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-ink">{ch.title}</h3>
                    <p className="font-mono-num text-[11px] text-ink-secondary">
                      {filledCount}/{timeline.length} créneaux immortalisés
                    </p>
                  </div>
                  {canLogProgress && (
                    <button
                      type="button"
                      onClick={() => onGoToPhotoChallenge(ch.title)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sage/35 bg-sage-soft px-3 py-1.5 text-xs font-semibold text-sage hover:bg-sage/20 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter une photo
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {timeline.map((entry) => {
                    const baseClass =
                      entry.status === 'filled'
                        ? 'border-sage/35 bg-sage-soft text-sage hover:bg-sage/20'
                        : entry.status === 'current'
                          ? 'border-copper/45 bg-copper-soft text-copper'
                          : entry.status === 'missed'
                            ? 'border-coral/35 bg-coral-soft text-coral'
                            : 'border-hairline bg-canvas text-ink-muted';
                    return (
                      <button
                        key={entry.slot}
                        type="button"
                        onClick={() => {
                          if (entry.log) {
                            onOpenLightbox(entry.log, false);
                          } else if (canLogProgress) {
                            onGoToPhotoChallenge(ch.title);
                          }
                        }}
                        className={`rounded-md border px-2.5 py-1 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${baseClass}`}
                        title={
                          entry.log
                            ? `Voir la photo H${entry.slot}`
                            : entry.status === 'current'
                              ? `Prendre la photo H${entry.slot}`
                              : `Créneau H${entry.slot}`
                        }
                      >
                        H{entry.slot} {entry.status === 'filled' ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Barre d'actions : Timelapse & filtre photographe */}
      {orderedPhotos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted mr-1">
              <Filter className="h-3.5 w-3.5" />
              Photographe :
            </span>
            <button
              type="button"
              onClick={() => setAuthorFilter('all')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                authorFilter === 'all'
                  ? 'bg-ink text-canvas font-semibold'
                  : 'border border-hairline bg-canvas text-ink-secondary hover:text-ink'
              }`}
            >
              Tous ({orderedPhotos.length})
            </button>
            {photographers.map((uid) => {
              const count = orderedPhotos.filter((p) => p.user_id === uid).length;
              const name = getParticipantName(participants, uid).split(' ')[0];
              const active = authorFilter === uid;
              return (
                <button
                  key={uid}
                  type="button"
                  onClick={() => setAuthorFilter(uid)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border border-sage/35 bg-sage-soft text-sage font-semibold'
                      : 'border border-hairline bg-canvas text-ink-secondary hover:text-ink'
                  }`}
                >
                  {name} ({count})
                </button>
              );
            })}
          </div>

          {filteredPhotos.length >= 2 && (
            <button
              type="button"
              onClick={() => onOpenLightbox(filteredPhotos[0], true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-1.5 font-display text-xs font-bold text-canvas hover:bg-white transition-colors cursor-pointer"
            >
              <Film className="h-3.5 w-3.5" />
              Lancer le Timelapse
            </button>
          )}
        </div>
      )}

      {/* Grille des photos */}
      {orderedPhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/60 p-10 text-center">
          <Camera className="mx-auto h-8 w-8 text-ink-muted" />
          <p className="mt-2 text-sm text-ink-secondary">Aucune photo souvenir pour le moment</p>
          <p className="mt-1 text-xs text-ink-muted">
            Ajoute des photos depuis la carte « 1 photo / heure » dans l’onglet Défis.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPhotos.map((log) => {
            const author = getParticipantName(participants, log.user_id);
            const displaySrc =
              (log.photo_path ? refreshedUrls[log.photo_path] : undefined) ||
              log.photo_url ||
              log.photo_path ||
              '';
            return (
              <div
                key={log.id}
                onClick={() => onOpenLightbox(log, false)}
                className="group overflow-hidden rounded-xl border border-hairline bg-surface cursor-pointer hover:border-hairline-strong transition-colors"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-canvas">
                  <img
                    src={displaySrc}
                    alt={log.note || 'Photo défi'}
                    onError={() => handleImageError(log.photo_path)}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {log.slot_index && (
                    <span className="absolute left-3 top-3 rounded-md border border-hairline bg-canvas/85 px-2 py-1 font-mono-num text-xs font-bold text-sage backdrop-blur-xs">
                      Heure {log.slot_index}
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="text-sm font-medium text-ink truncate">
                    {log.note || `Souvenir H${log.slot_index || ''}`}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Par {author} · {formatRelativeTime(log.created_at)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
