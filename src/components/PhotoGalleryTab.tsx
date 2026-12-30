import { useState } from 'react';
import { Camera, Film, Filter, Plus } from 'lucide-react';
import type { Challenge, ProgressLog, Session, SessionParticipant } from '../types';
import { buildPhotoSlotTimeline, sortPhotosChronologically } from '../lib/photoTimeline';
import { getParticipantName } from '../lib/stats';
import { formatRelativeTime } from '../lib/format';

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
                className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-zinc-100">{ch.title}</h3>
                    <p className="text-[11px] text-zinc-400">
                      {filledCount}/{timeline.length} créneaux immortalisés
                    </p>
                  </div>
                  {canLogProgress && (
                    <button
                      type="button"
                      onClick={() => onGoToPhotoChallenge(ch.title)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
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
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : entry.status === 'current'
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 animate-pulse'
                          : entry.status === 'missed'
                            ? 'border-rose-500/30 bg-rose-500/10 text-rose-300/80'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-500';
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
                        className={`rounded-lg border px-2.5 py-1 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${baseClass}`}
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 mr-1">
              <Filter className="h-3.5 w-3.5" />
              Photographe :
            </span>
            <button
              type="button"
              onClick={() => setAuthorFilter('all')}
              className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                authorFilter === 'all'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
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
                  className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-semibold'
                      : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5" />
              Lancer le Timelapse
            </button>
          )}
        </div>
      )}

      {/* Grille des photos */}
      {orderedPhotos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center">
          <Camera className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-2 text-sm text-zinc-300">Aucune photo souvenir pour le moment</p>
          <p className="mt-1 text-xs text-zinc-500">
            Ajoute des photos depuis la carte « 1 photo / heure » dans l’onglet Défis.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPhotos.map((log) => {
            const author = getParticipantName(participants, log.user_id);
            return (
              <div
                key={log.id}
                onClick={() => onOpenLightbox(log, false)}
                className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 cursor-pointer hover:border-emerald-500/40 transition-all"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-zinc-950">
                  <img
                    src={log.photo_url || log.photo_path || ''}
                    alt={log.note || 'Photo défi'}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {log.slot_index && (
                    <span className="absolute left-3 top-3 rounded-lg bg-zinc-950/80 px-2 py-1 font-mono-num text-xs font-bold text-emerald-400 backdrop-blur-sm">
                      Heure {log.slot_index}
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="text-sm font-medium text-zinc-100 truncate">
                    {log.note || `Souvenir H${log.slot_index || ''}`}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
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
