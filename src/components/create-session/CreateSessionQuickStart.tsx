import { useState } from 'react';
import { Bookmark, BookmarkX, ChevronDown, Loader2, Sparkles, Zap } from 'lucide-react';
import { SESSION_PRESETS, type SessionPreset } from '../../lib/presets';
import { formatHumanDuration } from '../../lib/format';
import { resolveQuickStartTab, type QuickStartTab } from '../../lib/templates';
import type { SessionBundle } from '../../types';
import { MODE_LABELS } from './wizardTypes';

export interface CreateSessionQuickStartProps {
  open: boolean;
  onToggleOpen: () => void;
  customTemplates: SessionBundle[];
  templatesLoading: boolean;
  removingTemplateId: string | null;
  expressLaunchingId: string | null;
  isBusy: boolean;
  onApplyPreset: (preset: SessionPreset) => void;
  onApplyTemplate: (template: SessionBundle) => void;
  onExpressLaunchPreset: (preset: SessionPreset) => Promise<void>;
  onExpressLaunchTemplate: (template: SessionBundle) => Promise<void>;
  onRemoveTemplate: (e: React.MouseEvent, sessionId: string) => Promise<void>;
}

export function CreateSessionQuickStart({
  open,
  onToggleOpen,
  customTemplates,
  templatesLoading,
  removingTemplateId,
  expressLaunchingId,
  isBusy,
  onApplyPreset,
  onApplyTemplate,
  onExpressLaunchPreset,
  onExpressLaunchTemplate,
  onRemoveTemplate,
}: CreateSessionQuickStartProps) {
  const [manualTab, setManualTab] = useState<QuickStartTab | null>(null);

  const activeTab = resolveQuickStartTab(customTemplates.length, manualTab);
  const showLoadingBeforeResolve = templatesLoading && manualTab === null;

  const handleToggle = () => {
    if (!open) {
      setManualTab(null);
    }
    onToggleOpen();
  };

  return (
    <section className="rounded-xl border border-hairline-strong bg-surface overflow-hidden">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-elevated/50 cursor-pointer"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Zap className="h-4 w-4 shrink-0 text-copper" />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-ink">
              Lancement express · Presets & modèles
            </p>
            <p className="truncate text-[11px] text-ink-secondary">
              Lance une session complète en 1 tap ou charge-la pour l’ajuster.
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
            open ? 'rotate-180 text-copper' : ''
          }`}
        />
      </button>

      {open && (
        <div className="border-t border-hairline px-4 py-3.5 space-y-3.5">
          {/* Switcher Prêts à jouer / Mes modèles */}
          <div className="inline-flex rounded-lg border border-hairline bg-canvas p-0.5">
            <button
              type="button"
              onClick={() => setManualTab('presets')}
              aria-pressed={activeTab === 'presets'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'presets'
                  ? 'bg-surface-elevated text-ink'
                  : 'text-ink-muted hover:text-ink-secondary'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-sage" />
              Prêts à jouer ({SESSION_PRESETS.length})
            </button>
            <button
              type="button"
              onClick={() => setManualTab('templates')}
              aria-pressed={activeTab === 'templates'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'templates'
                  ? 'bg-surface-elevated text-ink'
                  : 'text-ink-muted hover:text-ink-secondary'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5 text-copper" />
              Mes modèles ({customTemplates.length})
            </button>
          </div>

          {showLoadingBeforeResolve ? (
            <div className="rounded-xl border border-hairline bg-canvas/60 px-4 py-3 text-xs text-ink-muted">
              Chargement de tes modèles...
            </div>
          ) : activeTab === 'presets' ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {SESSION_PRESETS.map((preset) => {
                const launching = expressLaunchingId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className="flex min-w-0 flex-col justify-between rounded-xl border border-hairline bg-canvas/75 p-3.5 space-y-3"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-ink leading-snug">
                        {preset.name}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-secondary line-clamp-2">
                        {preset.subtitle}
                      </p>
                      <p className="mt-2 font-mono-num text-[11px] font-semibold text-sage">
                        {preset.challenges.length} défis ·{' '}
                        {formatHumanDuration(preset.duration_seconds)} · {MODE_LABELS[preset.mode]}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onExpressLaunchPreset(preset)}
                        className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-copper px-2.5 py-1.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {launching ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Zap className="h-3.5 w-3.5 fill-current" />
                        )}
                        Lancement express
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onApplyPreset(preset)}
                        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
                      >
                        Ajuster
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : templatesLoading ? (
            <div className="rounded-xl border border-hairline bg-canvas/60 px-4 py-3 text-xs text-ink-muted">
              Chargement de tes modèles...
            </div>
          ) : customTemplates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-hairline-strong bg-canvas/40 px-4 py-3.5 text-xs text-ink-muted">
              Aucun modèle enregistré pour le moment. Coche « Enregistrer comme modèle » à l’étape 3
              ou marque une session depuis l’historique.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {customTemplates.map((tpl) => {
                const isRemoving = removingTemplateId === tpl.session.id;
                const launching = expressLaunchingId === tpl.session.id;
                return (
                  <div
                    key={tpl.session.id}
                    className="flex min-w-0 flex-col justify-between rounded-xl border border-hairline bg-canvas/75 p-3.5 space-y-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-sm font-bold text-ink line-clamp-1">
                          {tpl.session.title}
                        </p>
                        <button
                          type="button"
                          disabled={isRemoving || isBusy}
                          onClick={(e) => void onRemoveTemplate(e, tpl.session.id)}
                          className="rounded-md p-1 text-ink-muted hover:bg-coral-soft hover:text-coral transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                          title="Retirer des modèles"
                          aria-label={`Retirer « ${tpl.session.title} » des modèles`}
                        >
                          <BookmarkX className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-ink-secondary line-clamp-2">
                        {tpl.session.description || MODE_LABELS[tpl.session.mode]}
                      </p>
                      <p className="mt-2 font-mono-num text-[11px] font-medium text-copper">
                        {tpl.challenges.length} défis ·{' '}
                        {tpl.session.duration_seconds > 0
                          ? formatHumanDuration(tpl.session.duration_seconds)
                          : 'Chrono libre'}{' '}
                        ·{' '}
                        {tpl.session.mode === 'competitive_solo' &&
                        tpl.session.ranking_rule === 'time'
                          ? 'Solo · Au chrono'
                          : MODE_LABELS[tpl.session.mode]}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onExpressLaunchTemplate(tpl)}
                        className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-copper px-2.5 py-1.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {launching ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Zap className="h-3.5 w-3.5 fill-current" />
                        )}
                        Lancement express
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onApplyTemplate(tpl)}
                        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
                      >
                        Ajuster
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
