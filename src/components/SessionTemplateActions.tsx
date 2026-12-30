import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, RotateCcw } from 'lucide-react';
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
