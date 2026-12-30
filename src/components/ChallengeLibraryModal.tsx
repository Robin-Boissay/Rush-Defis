import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Dumbbell,
  Gamepad2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CreateChallengeDraft } from '../types';
import {
  CHALLENGE_LIBRARY,
  scaleLibraryChallengeForDuration,
  type LibraryChallengeItem,
} from '../lib/challengeLibrary';

interface ChallengeLibraryModalProps {
  open: boolean;
  durationSeconds: number;
  existingTitles: string[];
  onAdd: (draft: CreateChallengeDraft) => void;
  onClose: () => void;
}

type LibraryCategory = 'all' | 'sport' | 'gaming' | 'fun' | 'other';

export function ChallengeLibraryModal({
  open,
  durationSeconds,
  existingTitles,
  onAdd,
  onClose,
}: ChallengeLibraryModalProps) {
  const [category, setCategory] = useState<LibraryCategory>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const existingNormalized = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const q = query.trim().toLowerCase();

  const items = CHALLENGE_LIBRARY.filter((item) => {
    if (category !== 'all' && item.draft.category !== category) return false;
    if (q) {
      const hay = `${item.draft.title} ${item.tagline} ${item.draft.unit}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handlePick = (item: LibraryChallengeItem) => {
    onAdd(scaleLibraryChallengeForDuration(item, durationSeconds));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bibliothèque d’idées de défis"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-100">
              <BookOpen className="h-4 w-4 text-emerald-400" />
              Bibliothèque de défis
            </h2>
            <p className="text-xs text-zinc-400">
              Pioche des défis prêts à jouer en 1 clic — tu pourras ajuster les objectifs ensuite.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la bibliothèque"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Category Tabs */}
        <div className="space-y-2.5 border-b border-zinc-800/80 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un exercice, jeu ou gage..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', label: 'Tous' },
                { key: 'sport', label: 'Sport' },
                { key: 'gaming', label: 'Gaming' },
                { key: 'fun', label: 'Fun & Photo' },
                { key: 'other', label: 'Bien-être' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategory(tab.key)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  category === tab.key
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {items.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              Aucun défi trouvé pour « {query} ».
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {items.map((item) => {
                const alreadyAdded = existingNormalized.has(item.draft.title.toLowerCase());
                const Icon =
                  item.draft.category === 'sport'
                    ? Dumbbell
                    : item.draft.category === 'gaming'
                      ? Gamepad2
                      : Sparkles;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/65 p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-zinc-100">
                          <Icon className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          {item.draft.title}
                        </span>
                        <span className="rounded-md bg-zinc-950 border border-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400 shrink-0">
                          {item.draft.scope === 'collective' ? 'Collectif' : 'Par pers.'}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400">{item.tagline}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-mono-num text-[11px] text-amber-300">
                        {item.draft.points} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePick(item)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          alreadyAdded
                            ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                        }`}
                      >
                        {alreadyAdded ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Ajouté (+1)
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            Ajouter
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
