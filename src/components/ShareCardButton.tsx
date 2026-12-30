import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Download, Eye, Loader2, Share2, X } from 'lucide-react';
import type { SessionBundle } from '../types';
import {
  canNativeSharePng,
  downloadSessionCard,
  generateShareCardBlob,
  shareOrDownloadSessionCard,
} from '../lib/shareCard';

interface ShareCardButtonProps {
  bundle: SessionBundle;
}

type BusyAction = 'share' | 'download' | 'preview' | null;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function ShareCardButton({ bundle }: ShareCardButtonProps) {
  const [busy, setBusy] = useState<BusyAction>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const nativeShareAvailable = canNativeSharePng();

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
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setPreviewBlob(null);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!previewUrl) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePreview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewUrl, closePreview]);

  const handleShare = async (existingBlob?: Blob) => {
    setBusy('share');
    setError(null);
    try {
      const outcome = await shareOrDownloadSessionCard(bundle, existingBlob);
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
      await downloadSessionCard(bundle, existingBlob);
      showFeedback('Carte PNG téléchargée !');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de télécharger la carte bilan.');
    } finally {
      setBusy(null);
    }
  };

  const handleOpenPreview = async () => {
    setBusy('preview');
    setError(null);
    try {
      const blob = await generateShareCardBlob(bundle);
      const nextUrl = URL.createObjectURL(blob);
      setPreviewBlob(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible de générer l'aperçu de la carte bilan.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleShare()}
          disabled={busy !== null}
          className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {busy === 'share' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Share2 className="h-4 w-4" />
          )}
          <span>{busy === 'share' ? 'Génération…' : 'Partager la carte bilan (PNG)'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleOpenPreview()}
          disabled={busy !== null}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700/90 bg-zinc-900/90 px-3 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          title="Prévisualiser la carte PNG avant partage"
        >
          {busy === 'preview' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          <span>Aperçu</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={busy !== null}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700/90 bg-zinc-900/90 px-3 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          title="Télécharger directement l'image PNG"
        >
          {busy === 'download' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>Télécharger</span>
        </button>
      </div>

      {feedback && (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400"
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
          onClick={closePreview}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu de la carte bilan PNG"
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
              <div>
                <h4 className="font-display text-sm font-bold text-zinc-100">
                  Aperçu de la carte bilan
                </h4>
                <p className="text-[11px] text-zinc-400">
                  Format PNG haute définition prêt à partager
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Fermer l'aperçu"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-zinc-950/90 p-3 sm:p-4">
              <img
                src={previewUrl}
                alt={`Carte bilan PNG de ${bundle.session.title}`}
                className="mx-auto w-full max-w-md rounded-xl border border-zinc-800 shadow-xl"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 bg-zinc-900/60 px-4 py-3">
              <button
                type="button"
                onClick={() => void handleDownload(previewBlob ?? undefined)}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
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
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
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
