import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { SessionBundle } from '../types';
import {
  type ShareCardMosaicOptions,
  type ShareCardMosaicTemplate,
  canNativeSharePng,
  downloadSessionCard,
  generateShareCardBlob,
  getAvailableMosaicTemplates,
  getDefaultMosaicTemplate,
  getSessionShareCardPhotos,
  shareOrDownloadSessionCard,
} from '../lib/shareCard';

interface ShareCardButtonProps {
  bundle: SessionBundle;
}

type BusyAction = 'share' | 'download' | null;

interface StoredMosaicConfig {
  templateCount?: ShareCardMosaicTemplate;
  selectedPhotoIds?: string[];
}

const MOSAIC_STORAGE_PREFIX = 'rush_defis_mosaic_';

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

function isValidMosaicTemplate(value: unknown): value is ShareCardMosaicTemplate {
  return value === 3 || value === 4 || value === 6 || value === 9 || value === 12;
}

function loadMosaicConfig(sessionId: string): StoredMosaicConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${MOSAIC_STORAGE_PREFIX}${sessionId}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    const templateCount = isValidMosaicTemplate(record.templateCount)
      ? record.templateCount
      : undefined;
    const selectedPhotoIds = Array.isArray(record.selectedPhotoIds)
      ? record.selectedPhotoIds.filter((id): id is string => typeof id === 'string')
      : undefined;
    return { templateCount, selectedPhotoIds };
  } catch {
    return null;
  }
}

function saveMosaicConfig(sessionId: string, config: StoredMosaicConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${MOSAIC_STORAGE_PREFIX}${sessionId}`, JSON.stringify(config));
  } catch {
    // Mode privé, quota dépassé ou stockage indisponible : ignorer silencieusement
  }
}

export function ShareCardButton({ bundle }: ShareCardButtonProps) {
  const sessionId = bundle.session.id;

  const [busy, setBusy] = useState<BusyAction>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isRefreshingPreview, setIsRefreshingPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);

  const [storedConfig, setStoredConfig] = useState<StoredMosaicConfig | null>(() =>
    loadMosaicConfig(sessionId),
  );

  const feedbackTimerRef = useRef<number | null>(null);
  const renderSeqRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);
  const nativeShareAvailable = canNativeSharePng();

  const allSessionPhotos = useMemo(() => getSessionShareCardPhotos(bundle), [bundle]);
  const totalPhotosCount = allSessionPhotos.length;

  const availableTemplates = useMemo(
    () => getAvailableMosaicTemplates(totalPhotosCount),
    [totalPhotosCount],
  );
  const defaultTemplate = useMemo(
    () => getDefaultMosaicTemplate(totalPhotosCount),
    [totalPhotosCount],
  );

  const showMosaicEditor = availableTemplates.length > 0;
  const storedTemplateCount = storedConfig?.templateCount;
  const storedSelectedPhotoIds = storedConfig?.selectedPhotoIds;

  const effectiveTemplate: ShareCardMosaicTemplate | null = useMemo(() => {
    if (!showMosaicEditor) return null;
    if (storedTemplateCount !== undefined && availableTemplates.includes(storedTemplateCount)) {
      return storedTemplateCount;
    }
    if (storedTemplateCount !== undefined) {
      const fitting = availableTemplates.filter((count) => count <= storedTemplateCount);
      if (fitting.length > 0) return fitting[fitting.length - 1];
    }
    return defaultTemplate;
  }, [showMosaicEditor, storedTemplateCount, availableTemplates, defaultTemplate]);

  const effectiveSelectedIds = useMemo(() => {
    if (effectiveTemplate === null) return [];
    const validIdSet = new Set(allSessionPhotos.map((photo) => photo.id));
    if (storedSelectedPhotoIds !== undefined) {
      const deduped: string[] = [];
      const seen = new Set<string>();
      for (const id of storedSelectedPhotoIds) {
        if (!seen.has(id) && validIdSet.has(id)) {
          deduped.push(id);
          seen.add(id);
          if (deduped.length >= effectiveTemplate) break;
        }
      }
      return deduped;
    }
    return allSessionPhotos.slice(0, effectiveTemplate).map((photo) => photo.id);
  }, [effectiveTemplate, allSessionPhotos, storedSelectedPhotoIds]);

  const selectedOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    effectiveSelectedIds.forEach((id, idx) => {
      map.set(id, idx + 1);
    });
    return map;
  }, [effectiveSelectedIds]);

  const mosaicOptions: ShareCardMosaicOptions | undefined = useMemo(() => {
    if (effectiveTemplate === null) return undefined;
    return {
      templateCount: effectiveTemplate,
      selectedPhotoIds: effectiveSelectedIds,
    };
  }, [effectiveTemplate, effectiveSelectedIds]);

  const persistMosaicConfig = useCallback(
    (nextConfig: StoredMosaicConfig) => {
      setStoredConfig(nextConfig);
      saveMosaicConfig(sessionId, nextConfig);
    },
    [sessionId],
  );

  // Recharger la config mémorisée si la session change
  useEffect(() => {
    setStoredConfig(loadMosaicConfig(sessionId));
    setIsPreviewOpen(false);
    renderSeqRef.current += 1;
    setIsRefreshingPreview(false);
    setPreviewBlob(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      previewUrlRef.current = null;
      return null;
    });
  }, [sessionId]);

  const showFeedback = useCallback((message: string) => {
    setFeedback(message);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3500);
  }, []);

  const closePreview = useCallback(() => {
    renderSeqRef.current += 1;
    setIsPreviewOpen(false);
    setIsRefreshingPreview(false);
    setPreviewBlob(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      previewUrlRef.current = null;
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isPreviewOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePreview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPreviewOpen, closePreview]);

  // Régénération en direct de l'aperçu PNG à l'ouverture et à chaque changement de mosaïque
  useEffect(() => {
    if (!isPreviewOpen) return;

    const seq = ++renderSeqRef.current;
    let cancelled = false;
    setIsRefreshingPreview(true);
    setError(null);

    void generateShareCardBlob(bundle, mosaicOptions)
      .then((blob) => {
        if (cancelled || renderSeqRef.current !== seq) return;
        const nextUrl = URL.createObjectURL(blob);
        setPreviewBlob(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          previewUrlRef.current = nextUrl;
          return nextUrl;
        });
      })
      .catch((err) => {
        if (cancelled || renderSeqRef.current !== seq) return;
        setError(
          err instanceof Error ? err.message : "Impossible de générer l'aperçu de la carte bilan.",
        );
      })
      .finally(() => {
        if (!cancelled && renderSeqRef.current === seq) {
          setIsRefreshingPreview(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isPreviewOpen, bundle, mosaicOptions]);

  const handleSelectTemplate = (nextTemplate: ShareCardMosaicTemplate) => {
    if (effectiveTemplate === nextTemplate) return;
    let nextSelected: string[];
    if (effectiveSelectedIds.length > nextTemplate) {
      nextSelected = effectiveSelectedIds.slice(0, nextTemplate);
    } else if (
      effectiveTemplate !== null &&
      effectiveSelectedIds.length === effectiveTemplate &&
      nextTemplate > effectiveTemplate
    ) {
      const selectedSet = new Set(effectiveSelectedIds);
      nextSelected = [...effectiveSelectedIds];
      for (const photo of allSessionPhotos) {
        if (nextSelected.length >= nextTemplate) break;
        if (!selectedSet.has(photo.id)) {
          nextSelected.push(photo.id);
          selectedSet.add(photo.id);
        }
      }
    } else {
      nextSelected = [...effectiveSelectedIds];
    }

    persistMosaicConfig({
      templateCount: nextTemplate,
      selectedPhotoIds: nextSelected,
    });
  };

  const handleTogglePhoto = (photoId: string) => {
    if (effectiveTemplate === null) return;
    const isAlreadySelected = selectedOrderMap.has(photoId);
    if (isAlreadySelected) {
      const nextSelected = effectiveSelectedIds.filter((id) => id !== photoId);
      persistMosaicConfig({
        templateCount: effectiveTemplate,
        selectedPhotoIds: nextSelected,
      });
      return;
    }

    if (effectiveSelectedIds.length >= effectiveTemplate) return;

    persistMosaicConfig({
      templateCount: effectiveTemplate,
      selectedPhotoIds: [...effectiveSelectedIds, photoId],
    });
  };

  const handleResetSelection = () => {
    if (effectiveTemplate === null) return;
    const defaultIds = allSessionPhotos.slice(0, effectiveTemplate).map((photo) => photo.id);
    persistMosaicConfig({
      templateCount: effectiveTemplate,
      selectedPhotoIds: defaultIds,
    });
  };

  const handleClearSelection = () => {
    if (effectiveTemplate === null) return;
    persistMosaicConfig({
      templateCount: effectiveTemplate,
      selectedPhotoIds: [],
    });
  };

  const handleShare = async (existingBlob?: Blob) => {
    setBusy('share');
    setError(null);
    try {
      const outcome = await shareOrDownloadSessionCard(bundle, existingBlob, mosaicOptions);
      showFeedback(outcome === 'shared' ? 'Carte bilan partagée !' : 'Carte PNG téléchargée !');
    } catch (err) {
      if (!isAbortError(err)) {
        setError(
          err instanceof Error ? err.message : 'Impossible de générer ou partager la carte bilan.',
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDownload = async (existingBlob?: Blob) => {
    setBusy('download');
    setError(null);
    try {
      await downloadSessionCard(bundle, existingBlob, mosaicOptions);
      showFeedback('Carte PNG téléchargée !');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de télécharger la carte bilan.');
    } finally {
      setBusy(null);
    }
  };

  const handleOpenPreview = () => {
    setError(null);
    setIsPreviewOpen(true);
  };

  const isSelectionFull =
    effectiveTemplate !== null && effectiveSelectedIds.length >= effectiveTemplate;

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-nowrap items-center gap-2">
        <button
          type="button"
          onClick={handleOpenPreview}
          disabled={busy !== null}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-elevated transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          title="Prévisualiser la carte PNG et ajuster la mosaïque"
        >
          <Eye className="h-3.5 w-3.5 shrink-0" />
          <span>Aperçu</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={busy !== null}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-elevated transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          title="Télécharger directement l'image PNG"
        >
          {busy === 'download' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>Télécharger</span>
        </button>

        <button
          type="button"
          onClick={() => void handleShare()}
          disabled={busy !== null}
          aria-label="Partager la carte bilan"
          title="Partager la carte bilan"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-canvas hover:bg-white active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {busy === 'share' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Share2 className="h-4 w-4" />
          )}
        </button>
      </div>

      {feedback && (
        <p role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-sage">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}

      {error && !isPreviewOpen && (
        <p
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-lg border border-coral/35 bg-coral-soft px-3 py-2 text-xs text-coral"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {isPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-5 backdrop-blur-xs"
          onClick={closePreview}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu de la carte bilan PNG"
            className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-xl border border-hairline-strong bg-surface shadow-2xl ${
              showMosaicEditor ? 'max-w-4xl' : 'max-w-lg'
            }`}
            onClick={(event) => event.stopPropagation()}
          >
            {/* En-tête modale */}
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
              <div className="min-w-0">
                <h4 className="font-display text-sm font-bold text-ink">
                  Aperçu de la carte bilan
                </h4>
                <p className="text-[11px] text-ink-secondary">
                  {showMosaicEditor
                    ? 'Choisis le gabarit et l’ordre des photos pour personnaliser la mosaïque'
                    : 'Format PNG haute définition prêt à partager'}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Fermer l'aperçu"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Corps modale */}
            <div
              className={`flex-1 overflow-y-auto bg-canvas ${
                showMosaicEditor
                  ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden'
                  : ''
              }`}
            >
              {/* Zone image PNG */}
              <div className="relative flex flex-col items-center justify-start p-3 sm:p-4 lg:overflow-y-auto">
                {error && (
                  <p
                    role="alert"
                    className="mb-3 inline-flex w-full max-w-md items-center gap-1.5 rounded-lg border border-coral/35 bg-coral-soft px-3 py-2 text-xs text-coral"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}

                {previewUrl ? (
                  <div className="relative mx-auto w-full max-w-md">
                    <img
                      src={previewUrl}
                      alt={`Carte bilan PNG de ${bundle.session.title}`}
                      className={`w-full rounded-lg border border-hairline shadow-xl transition-opacity duration-150 ${
                        isRefreshingPreview ? 'opacity-65' : 'opacity-100'
                      }`}
                    />
                    {isRefreshingPreview && (
                      <div className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-hairline-strong bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-ink shadow-lg backdrop-blur-xs">
                        <Loader2 className="h-3 w-3 animate-spin text-sage" />
                        <span>Mise à jour…</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex min-h-[320px] w-full max-w-md flex-col items-center justify-center gap-2.5 rounded-lg border border-hairline bg-surface/50 p-6 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-sage" />
                    <p className="text-xs font-medium text-ink-secondary">
                      Génération de la carte bilan…
                    </p>
                  </div>
                )}
              </div>

              {/* Éditeur de mosaïque photo (dès 3+ photos) */}
              {showMosaicEditor && effectiveTemplate !== null && (
                <aside className="flex flex-col gap-4 border-t border-hairline bg-surface p-4 lg:overflow-y-auto lg:border-l lg:border-t-0">
                  {/* Sélecteur de gabarit */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                        <LayoutGrid className="h-3.5 w-3.5 text-sage" />
                        Gabarit mosaïque
                      </span>
                      <span className="font-mono-num text-[11px] text-ink-secondary">
                        {totalPhotosCount} photo{totalPhotosCount > 1 ? 's' : ''} dispo
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label="Nombre de photos de la mosaïque"
                      className="flex flex-wrap gap-1.5"
                    >
                      {availableTemplates.map((count) => {
                        const active = count === effectiveTemplate;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => handleSelectTemplate(count)}
                            aria-pressed={active}
                            className={`inline-flex h-8 min-w-[3.25rem] items-center justify-center rounded-lg border px-2.5 font-mono-num text-xs font-bold transition-colors cursor-pointer ${
                              active
                                ? 'border-sage bg-sage-soft text-sage'
                                : 'border-hairline-strong bg-canvas text-ink-secondary hover:bg-surface-elevated hover:text-ink'
                            }`}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sélection & ordre des photos */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                        Photos ({effectiveSelectedIds.length}/{effectiveTemplate})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleClearSelection}
                          disabled={effectiveSelectedIds.length === 0}
                          className="inline-flex items-center gap-1 rounded-md border border-hairline bg-canvas px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-elevated hover:text-ink disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          title="Désélectionner toutes les photos pour choisir l'ordre depuis zéro"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Vider</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetSelection}
                          className="inline-flex items-center gap-1 rounded-md border border-hairline bg-canvas px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer"
                          title="Rétablir l'ordre chronologique automatique"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Auto</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] leading-relaxed text-ink-secondary">
                      {isSelectionFull
                        ? 'Clique sur une photo numérotée pour la retirer et réorganiser l’ordre.'
                        : 'Clique sur les photos dans l’ordre voulu. Les emplacements restants sont complétés automatiquement.'}
                    </p>

                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
                      {allSessionPhotos.map((photo) => {
                        const orderIndex = selectedOrderMap.get(photo.id);
                        const isSelected = orderIndex !== undefined;
                        const disabled = !isSelected && isSelectionFull;

                        return (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => handleTogglePhoto(photo.id)}
                            disabled={disabled}
                            aria-pressed={isSelected}
                            aria-label={
                              isSelected
                                ? `Retirer ${photo.slotLabel} (position ${orderIndex})`
                                : `Ajouter ${photo.slotLabel} à la mosaïque`
                            }
                            title={
                              disabled
                                ? 'Limite du gabarit atteinte : retire une photo sélectionnée pour la remplacer'
                                : `${photo.slotLabel} · ${photo.caption}`
                            }
                            className={`group relative aspect-square overflow-hidden rounded-lg border bg-surface-elevated text-left transition-all ${
                              isSelected
                                ? 'border-sage ring-2 ring-sage/45 cursor-pointer'
                                : disabled
                                  ? 'border-hairline opacity-45 cursor-not-allowed'
                                  : 'border-hairline hover:border-hairline-strong cursor-pointer'
                            }`}
                          >
                            <img
                              src={photo.url}
                              alt={photo.caption}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/85 to-transparent" />
                            <span className="pointer-events-none absolute bottom-1 left-1.5 rounded bg-black/70 px-1 py-0.5 font-mono-num text-[10px] font-bold text-white">
                              {photo.slotLabel}
                            </span>

                            {isSelected && (
                              <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sage px-1 font-mono-num text-[11px] font-extrabold text-canvas shadow-md">
                                {orderIndex}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </aside>
              )}
            </div>

            {/* Pied de modale */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline bg-surface px-4 py-3">
              <button
                type="button"
                onClick={() => void handleDownload(previewBlob ?? undefined)}
                disabled={busy !== null || isRefreshingPreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {busy === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Télécharger PNG</span>
              </button>

              {nativeShareAvailable && (
                <button
                  type="button"
                  onClick={() => void handleShare(previewBlob ?? undefined)}
                  disabled={busy !== null || isRefreshingPreview}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 font-display text-xs font-bold text-canvas hover:bg-white disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {busy === 'share' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                  <span>Partager</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
