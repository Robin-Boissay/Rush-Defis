import { Undo2, X } from 'lucide-react';
import type { ProgressLog } from '../types';
import type { SessionToastState } from '../hooks/useSessionController';

export interface SessionToastProps {
  toast: SessionToastState | null;
  onUndo: (log: ProgressLog) => void;
  onDismiss: () => void;
}

/**
 * Toast de confirmation/annulation non bloquant pour SessionPage.
 *
 * Positionné dans le bandeau supérieur (au-dessus du header sticky, en tenant compte
 * de la safe-area iOS) afin de ne jamais recouvrir les cartes de défis ni les boutons
 * d'action rapides en bas d'écran sur mobile.
 *
 * Le conteneur et le texte restent en `pointer-events-none` (les clics passent au travers
 * quoi qu'il arrive) ; seuls les boutons « Annuler » et « Fermer » captent les clics.
 */
export function SessionToast({ toast, onUndo, onDismiss }: SessionToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="session-toast"
      className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] sm:top-[calc(0.75rem+env(safe-area-inset-top))] z-40 flex justify-center px-3"
    >
      <div className="pointer-events-none flex max-w-[min(calc(100vw-1.5rem),28rem)] items-center gap-2 rounded-full sm:rounded-xl border border-hairline-strong bg-surface-elevated/95 py-1.5 pl-3.5 pr-2 shadow-lg backdrop-blur-md animate-home-morph">
        <span className="truncate text-xs font-medium text-ink">{toast.text}</span>
        {toast.log && (
          <button
            type="button"
            onClick={() => onUndo(toast.log!)}
            className="pointer-events-auto inline-flex shrink-0 items-center gap-1 rounded-full sm:rounded-md border border-copper/35 bg-copper-soft px-2.5 py-1 text-xs font-semibold text-copper transition-colors hover:bg-copper/20 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Annuler
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fermer la notification"
          title="Fermer"
          className="pointer-events-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
