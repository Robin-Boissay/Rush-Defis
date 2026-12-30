import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck, Check, RotateCcw } from 'lucide-react';
import { dataService } from '../services/dataService';
import type { Session } from '../types';

interface SessionTemplateActionsProps {
  session: Session;
  isHost: boolean;
  compact?: boolean;
  onTemplateChange?: (isTemplate: boolean) => void;
  onNotify?: (message: string) => void;
}

export function SessionTemplateActions({
  session,
  isHost,
  compact = false,
  onTemplateChange,
  onNotify,
}: SessionTemplateActionsProps) {
  const navigate = useNavigate();
  const [isTemplate, setIsTemplate] = useState(Boolean(session.is_template));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setIsTemplate(Boolean(session.is_template));
  }, [session.is_template]);

  const handleRelaunch = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    navigate(`/sessions/new?from=${session.id}`);
  };

  const handleToggleTemplate = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (saving) return;

    const nextValue = !isTemplate;
    setSaving(true);
    setIsTemplate(nextValue);

    try {
      await dataService.setSessionTemplate(session.id, nextValue);
      onTemplateChange?.(nextValue);
      onNotify?.(
        nextValue
          ? 'Session sauvegardée comme modèle réutilisable !'
          : 'Session retirée de tes modèles.',
      );
    } catch (err) {
      setIsTemplate(!nextValue);
      onNotify?.(
        err instanceof Error ? err.message : 'Impossible de mettre à jour le statut modèle.',
      );
    } finally {
      setSaving(false);
    }
  };

  const sizeClasses = compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleRelaunch}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer ${sizeClasses}`}
        title="Pré-remplir une nouvelle session avec ces défis et paramètres"
      >
        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
        {compact ? 'Relancer' : 'Relancer cette session'}
      </button>

      {isHost && (
        <button
          type="button"
          disabled={saving}
          aria-pressed={isTemplate}
          onClick={(e) => void handleToggleTemplate(e)}
          className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-colors cursor-pointer disabled:opacity-50 ${sizeClasses} ${
            isTemplate
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:border-amber-500/40 hover:text-amber-300'
          }`}
          title={
            isTemplate
              ? 'Retirer cette session de tes modèles personnalisés'
              : 'Enregistrer cette configuration comme modèle réutilisable'
          }
        >
          <Bookmark className={`h-3.5 w-3.5 shrink-0 ${isTemplate ? 'fill-current' : ''}`} />
          {compact
            ? isTemplate
              ? 'Modèle actif'
              : 'Modèle'
            : isTemplate
              ? 'Modèle enregistré'
              : 'Sauvegarder comme modèle'}
        </button>
      )}
    </div>
  );
}

interface SessionTemplateBookmarkButtonProps {
  session: Session;
  onTemplateChange?: (isTemplate: boolean) => void;
  onNotify?: (message: string) => void;
}

export function SessionTemplateBookmarkButton({
  session,
  onTemplateChange,
  onNotify,
}: SessionTemplateBookmarkButtonProps) {
  const [isTemplate, setIsTemplate] = useState(Boolean(session.is_template));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<'saved' | 'removed' | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsTemplate(Boolean(session.is_template));
  }, [session.is_template]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (kind: 'saved' | 'removed') => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(kind);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
    }, 2800);
  };

  const handleToggleTemplate = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (saving) return;

    const nextValue = !isTemplate;
    setSaving(true);
    setIsTemplate(nextValue);

    try {
      await dataService.setSessionTemplate(session.id, nextValue);
      onTemplateChange?.(nextValue);
      showFeedback(nextValue ? 'saved' : 'removed');
      onNotify?.(
        nextValue
          ? 'Modèle enregistré ! Tu pourras le réutiliser à la création d’une session.'
          : 'Session retirée de tes modèles.',
      );
    } catch (err) {
      setIsTemplate(!nextValue);
      setFeedback(null);
      onNotify?.(
        err instanceof Error ? err.message : 'Impossible de mettre à jour le statut modèle.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        disabled={saving}
        aria-pressed={isTemplate}
        aria-label={
          isTemplate
            ? 'Modèle enregistré (cliquer pour retirer des modèles)'
            : 'Enregistrer cette session comme modèle'
        }
        title={
          isTemplate
            ? 'Modèle enregistré (cliquer pour retirer)'
            : 'Enregistrer comme modèle'
        }
        onClick={(e) => void handleToggleTemplate(e)}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-all cursor-pointer disabled:opacity-50 active:scale-95 ${
          isTemplate
            ? 'border-amber-500/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            : 'border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-amber-500/40 hover:text-amber-300'
        }`}
      >
        {isTemplate ? (
          <BookmarkCheck className="h-4 w-4 fill-amber-400/25" />
        ) : (
          <Bookmark className="h-4 w-4" />
        )}
      </button>

      {feedback && (
        <span
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute right-0 top-full z-20 mt-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-xl ${
            feedback === 'saved'
              ? 'border-amber-500/50 bg-zinc-950 text-amber-300 ring-1 ring-amber-500/20'
              : 'border-zinc-700 bg-zinc-950 text-zinc-200'
          }`}
        >
          {feedback === 'saved' && <Check className="h-3 w-3 shrink-0 text-emerald-400" />}
          {feedback === 'saved' ? 'Modèle enregistré' : 'Modèle retiré'}
        </span>
      )}
    </div>
  );
}
