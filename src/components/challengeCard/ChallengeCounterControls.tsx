import { useState } from 'react';
import { ChevronDown, Plus, Undo2 } from 'lucide-react';
import type { Challenge, ProgressLog } from '../../types';
import { formatChallengeValue } from '../../lib/format';
import type { ChallengeContribution } from './types';

interface ChallengeCounterControlsProps {
  challenge: Challenge;
  busy: boolean;
  myLastLog: ProgressLog | undefined;
  hasContributions: boolean;
  contributions: ChallengeContribution[];
  currentUserId: string;
  onTriggerLog: (delta: number, note?: string | null) => Promise<void>;
  onUndo: (log: ProgressLog) => Promise<void>;
}

export function ChallengeCounterControls({
  challenge,
  busy,
  myLastLog,
  hasContributions,
  contributions,
  currentUserId,
  onTriggerLog,
  onUndo,
}: ChallengeCounterControlsProps) {
  const [customVal, setCustomVal] = useState('');
  const [counterDetailsOpen, setCounterDetailsOpen] = useState(false);
  const [counterNote, setCounterNote] = useState('');

  const isCounterDetailsOpen = counterDetailsOpen || counterNote.trim().length > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {Array.from(
          new Set(challenge.quick_steps?.length ? challenge.quick_steps : [1, 5, 10, 25]),
        ).map((step) => (
          <button
            key={step}
            type="button"
            disabled={busy}
            onClick={() => {
              const noteToSend = counterNote.trim() || null;
              setCounterNote('');
              setCounterDetailsOpen(false);
              void onTriggerLog(step, noteToSend);
            }}
            className="flex-1 basis-14 min-h-11 rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 py-2 font-mono-num text-sm font-bold text-ink hover:border-ink/40 hover:bg-surface-hover active:scale-[0.97] transition-all cursor-pointer"
          >
            +{step}
          </button>
        ))}
      </div>

      {/* Barre secondaire : tiroir 1-tap + Annuler immédiat */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => setCounterDetailsOpen((v) => !v)}
          aria-expanded={isCounterDetailsOpen}
          className={`inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            isCounterDetailsOpen
              ? 'bg-surface-elevated text-ink'
              : 'text-ink-muted hover:bg-surface-elevated/60 hover:text-ink-secondary'
          }`}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              isCounterDetailsOpen ? 'rotate-180 text-copper' : ''
            }`}
          />
          <span className="truncate">Détails · saisie libre / note</span>
        </button>

        {myLastLog && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUndo(myLastLog)}
            title={`Annuler +${myLastLog.delta_value}`}
            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 font-mono-num text-xs font-semibold text-ink-secondary hover:border-coral/40 hover:text-coral transition-colors cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />-{myLastLog.delta_value}
          </button>
        )}
      </div>

      {/* Tiroir dépliable : saisie personnalisée, note et répartition par joueur */}
      {isCounterDetailsOpen && (
        <div className="space-y-2.5 rounded-lg border border-hairline bg-canvas/70 p-2.5">
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              value={customVal}
              onChange={(e) => setCustomVal(e.target.value)}
              placeholder="Quantité personnalisée..."
              aria-label="Quantité personnalisée"
              className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-3 font-mono-num text-xs text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-ink/45 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || !Number(customVal)}
              onClick={() => {
                const v = Number(customVal);
                if (v > 0) {
                  const noteToSend = counterNote.trim() || null;
                  setCustomVal('');
                  setCounterNote('');
                  setCounterDetailsOpen(false);
                  void onTriggerLog(v, noteToSend);
                }
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-hover disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter
            </button>
          </div>

          <input
            type="text"
            value={counterNote}
            onChange={(e) => setCounterNote(e.target.value)}
            maxLength={120}
            placeholder="Note rapide (ex : Série de 50 non-stop !)"
            aria-label="Note rapide"
            className={`h-9 w-full rounded-lg border bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none ${
              counterNote.trim()
                ? 'border-copper/50 focus:border-copper'
                : 'border-hairline focus:border-ink/45'
            }`}
          />

          {hasContributions && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-2 text-[11px] text-ink-muted">
              <span className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
                Répartition :
              </span>
              {contributions.map((c) => (
                <span
                  key={c.userId}
                  className={`inline-flex items-baseline gap-1 ${
                    c.userId === currentUserId ? 'text-ink font-semibold' : ''
                  }`}
                >
                  <span>{c.name}</span>
                  <span className="font-mono-num font-bold">
                    {formatChallengeValue(challenge.type, c.value, '')}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
