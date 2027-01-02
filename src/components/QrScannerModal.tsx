import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CameraOff,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  QrCode,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { extractFriendCodeFromQr, extractSessionCodeFromQr } from '../lib/qrParse';

export interface QrScannerModalProps {
  mode: 'session' | 'friend';
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

interface DetectedBarcodeLike {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: BarcodeDetectorConstructorLike;
}

type ScannerStatus = 'initializing' | 'scanning' | 'camera-unavailable' | 'unsupported';

const SCAN_INTERVAL_MS = 250;

function parseCodeForMode(raw: string, mode: 'session' | 'friend'): string | null {
  return mode === 'session' ? extractSessionCodeFromQr(raw) : extractFriendCodeFromQr(raw);
}

function getWrongQrMessage(raw: string, mode: 'session' | 'friend'): string {
  if (mode === 'session' && extractFriendCodeFromQr(raw)) {
    return 'Ce QR correspond à un Code Ami — utilise la page Amis pour l’ajouter.';
  }
  if (mode === 'friend' && extractSessionCodeFromQr(raw)) {
    return 'Ce QR correspond à une session — utilise Rejoindre pour entrer dans la partie.';
  }
  return mode === 'session'
    ? 'QR détecté, mais aucun code de session RushDéfis reconnu.'
    : 'QR détecté, mais aucun Code Ami RushDéfis reconnu.';
}

function getCameraErrorMessage(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Accès à la caméra refusé. Autorise la caméra ou importe une capture d’écran du QR.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Aucune caméra détectée sur cet appareil. Importe une image ou colle le lien.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'La caméra est déjà utilisée par une autre application.';
    }
  }
  return 'Impossible d’accéder à la caméra. Importe une image contenant le QR ou colle le lien.';
}

export function QrScannerModal({ mode, open, onClose, onDetected }: QrScannerModalProps) {
  const titleId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const detectingRef = useRef(false);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);

  const [status, setStatus] = useState<ScannerStatus>('initializing');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanHint, setScanHint] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [readingImage, setReadingImage] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stopCamera = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    detectingRef.current = false;
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    onCloseRef.current();
  }, [stopCamera]);

  const completeDetection = useCallback(
    (code: string) => {
      if (detectedRef.current) return;
      detectedRef.current = true;
      stopCamera();
      onDetectedRef.current(code);
    },
    [stopCamera],
  );

  // Fermeture au clavier (Escape)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  // Initialisation du BarcodeDetector + flux caméra avec nettoyage strict
  useEffect(() => {
    if (!open) {
      stopCamera();
      detectorRef.current = null;
      return;
    }

    let cancelled = false;
    detectedRef.current = false;
    setStatus('initializing');
    setCameraError(null);
    setScanHint(null);
    setImageError(null);
    setManualInput('');
    setManualError(null);

    const startScanner = async () => {
      const DetectorCtor = (window as WindowWithBarcodeDetector).BarcodeDetector;
      if (typeof DetectorCtor !== 'function') {
        if (!cancelled) setStatus('unsupported');
        return;
      }

      if (typeof DetectorCtor.getSupportedFormats === 'function') {
        try {
          const formats = await DetectorCtor.getSupportedFormats();
          if (cancelled) return;
          if (Array.isArray(formats) && !formats.includes('qr_code')) {
            setStatus('unsupported');
            return;
          }
        } catch {
          // On tente quand même l'instanciation directe ci-dessous
        }
      }

      let detector: BarcodeDetectorLike;
      try {
        detector = new DetectorCtor({ formats: ['qr_code'] });
      } catch {
        if (!cancelled) setStatus('unsupported');
        return;
      }

      if (cancelled) return;
      detectorRef.current = detector;

      const hasGetUserMedia =
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices) &&
        typeof navigator.mediaDevices.getUserMedia === 'function';

      if (!hasGetUserMedia) {
        setCameraError('Aucune caméra accessible dans ce navigateur.');
        setStatus('camera-unavailable');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch (err) {
        if (cancelled) return;
        setCameraError(getCameraErrorMessage(err));
        setStatus('camera-unavailable');
        return;
      }

      if (cancelled) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      streamRef.current = stream;
      setStatus('scanning');

      intervalRef.current = window.setInterval(() => {
        if (cancelled || detectedRef.current || detectingRef.current) return;
        const currentVideo = videoRef.current;
        if (!currentVideo || currentVideo.readyState < 2 || currentVideo.videoWidth === 0) {
          return;
        }
        detectingRef.current = true;
        void detector
          .detect(currentVideo)
          .then((barcodes) => {
            if (cancelled || detectedRef.current || barcodes.length === 0) return;
            let firstInvalidRaw: string | null = null;
            for (const barcode of barcodes) {
              const raw = barcode.rawValue?.trim();
              if (!raw) continue;
              const parsed = parseCodeForMode(raw, mode);
              if (parsed) {
                completeDetection(parsed);
                return;
              }
              if (!firstInvalidRaw) firstInvalidRaw = raw;
            }
            if (firstInvalidRaw) {
              setScanHint(getWrongQrMessage(firstInvalidRaw, mode));
            }
          })
          .catch(() => {
            // Ignore une frame temporairement illisible
          })
          .finally(() => {
            detectingRef.current = false;
          });
      }, SCAN_INTERVAL_MS);
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
      detectorRef.current = null;
    };
  }, [open, mode, retryNonce, stopCamera, completeDetection]);

  // Attache le flux caméra au <video> dès que le statut passe à 'scanning' et que l'élément est monté
  useEffect(() => {
    if (!open || status !== 'scanning') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
      void video.play().catch(() => {
        // Certains navigateurs gèrent l'autoplay via l'attribut autoPlay + muted
      });
    }
  }, [open, status]);

  if (!open) return null;

  const isSession = mode === 'session';
  const parsedManualCode = parseCodeForMode(manualInput, mode);
  const canReadClipboard =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard) &&
    typeof navigator.clipboard.readText === 'function';
  const canRetryCamera =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getUserMedia === 'function';

  const handleImageFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !detectorRef.current) return;

    setReadingImage(true);
    setImageError(null);
    try {
      if (typeof createImageBitmap !== 'function') {
        setImageError('Lecture d’image non prise en charge par ce navigateur.');
        return;
      }
      const bitmap = await createImageBitmap(file);
      try {
        const barcodes = await detectorRef.current.detect(bitmap);
        let firstInvalidRaw: string | null = null;
        for (const barcode of barcodes) {
          const raw = barcode.rawValue?.trim();
          if (!raw) continue;
          const parsed = parseCodeForMode(raw, mode);
          if (parsed) {
            completeDetection(parsed);
            return;
          }
          if (!firstInvalidRaw) firstInvalidRaw = raw;
        }
        if (firstInvalidRaw) {
          setImageError(getWrongQrMessage(firstInvalidRaw, mode));
        } else {
          setImageError('Aucun QR code détecté sur cette image. Essaie une photo plus nette.');
        }
      } finally {
        bitmap.close();
      }
    } catch {
      setImageError('Impossible d’analyser cette image.');
    } finally {
      setReadingImage(false);
    }
  };

  const handleClipboardPasteClick = async () => {
    if (!canReadClipboard) return;
    setManualError(null);
    try {
      const text = await navigator.clipboard.readText();
      const trimmed = text.trim();
      if (!trimmed) return;
      setManualInput(trimmed);
      const parsed = parseCodeForMode(trimmed, mode);
      if (parsed) {
        completeDetection(parsed);
      } else {
        setManualError(
          isSession
            ? 'Aucun code de session reconnu dans le presse-papiers.'
            : 'Aucun Code Ami (ex : CHLOE#5590) reconnu dans le presse-papiers.',
        );
      }
    } catch {
      setManualError('Accès au presse-papiers refusé. Colle directement dans le champ.');
    }
  };

  const handleInputPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (!pasted.trim()) return;
    const parsed = parseCodeForMode(pasted, mode);
    if (parsed) {
      event.preventDefault();
      setManualInput(pasted.trim());
      setManualError(null);
      completeDetection(parsed);
    }
  };

  const handleManualSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!parsedManualCode) {
      setManualError(
        isSession
          ? 'Entre un code de session valide (ex : 10H0) ou un lien /join/.'
          : 'Entre un Code Ami valide (ex : CHLOE#5590) ou un lien /friends?add=.',
      );
      return;
    }
    completeDetection(parsedManualCode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-4 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-xl border border-hairline-strong bg-surface p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-copper/35 bg-copper-soft text-copper">
              <QrCode className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                SCANNER QR
              </p>
              <h2
                id={titleId}
                className="mt-0.5 font-display text-lg font-bold tracking-tight text-ink"
              >
                {isSession ? 'Rejoindre par QR code' : 'Ajouter un ami par QR code'}
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {isSession
                  ? 'Scanne le QR d’invitation d’une session RushDéfis.'
                  : 'Scanne le QR Code Ami affiché sur le téléphone de ton ami.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fermer le scanner QR"
            className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleImageFileChange(e)}
          className="sr-only"
          aria-label="Choisir une image contenant un QR code"
        />

        {/* Corps selon les capacités du navigateur */}
        <div className="mt-4 space-y-3.5">
          {status === 'initializing' && (
            <div className="flex aspect-square max-h-72 w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-hairline bg-canvas text-ink-secondary">
              <Loader2 className="h-6 w-6 animate-spin text-copper" />
              <p className="font-mono-num text-xs uppercase tracking-[0.12em]">
                Initialisation caméra…
              </p>
            </div>
          )}

          {status === 'scanning' && (
            <>
              <div className="relative aspect-square max-h-80 w-full overflow-hidden rounded-xl border border-hairline-strong bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-full w-full object-cover"
                />

                {/* Viseur Swiss / copper */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25"
                >
                  <div className="relative h-52 w-52 sm:h-56 sm:w-56">
                    {/* 4 coins cuivrés */}
                    <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-md border-l-[3px] border-t-[3px] border-copper" />
                    <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-md border-r-[3px] border-t-[3px] border-copper" />
                    <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-md border-b-[3px] border-l-[3px] border-copper" />
                    <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-md border-b-[3px] border-r-[3px] border-copper" />
                    {/* Repère central discret */}
                    <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-copper/60" />
                    <span className="absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-copper/60" />
                  </div>
                </div>

                {/* Bandeau statut en bas du flux */}
                <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
                  {scanHint ? (
                    <p
                      role="status"
                      className="rounded-lg border border-coral/45 bg-surface/95 px-3 py-1.5 text-center text-xs font-medium text-coral backdrop-blur-xs"
                    >
                      {scanHint}
                    </p>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/35 bg-black/75 px-3 py-1 font-mono-num text-[11px] font-semibold text-white backdrop-blur-xs">
                      <Camera className="h-3.5 w-3.5 text-copper" />
                      Place le QR code dans le viseur
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={readingImage}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated disabled:opacity-45 cursor-pointer"
                >
                  {readingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin text-copper" />
                  ) : (
                    <ImagePlus className="h-4 w-4 text-copper" />
                  )}
                  Choisir une image / capture
                </button>
              </div>

              {imageError && (
                <p role="alert" className="text-xs text-coral">
                  {imageError}
                </p>
              )}
            </>
          )}

          {status === 'camera-unavailable' && (
            <div className="space-y-3 rounded-xl border border-hairline bg-canvas p-4">
              <div className="flex items-start gap-2.5">
                <CameraOff className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
                <p className="text-xs leading-relaxed text-ink-secondary">
                  {cameraError || 'La caméra est indisponible sur cet appareil.'}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={readingImage}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-45 cursor-pointer"
                >
                  {readingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  Importer une image / capture
                </button>

                {canRetryCamera && (
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Réessayer
                  </button>
                )}
              </div>

              {imageError && (
                <p role="alert" className="text-xs text-coral">
                  {imageError}
                </p>
              )}
            </div>
          )}

          {status === 'unsupported' && (
            <div className="rounded-xl border border-steel/35 bg-steel-soft/60 p-4">
              <div className="flex items-start gap-3">
                <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-steel" />
                <p className="text-xs leading-relaxed text-ink">
                  Ton navigateur ne supporte pas la lecture QR directe dans l’app — ouvre l’appareil
                  photo natif de ton téléphone pour scanner le QR, ou colle le lien ci-dessous.
                </p>
              </div>
            </div>
          )}

          {/* Champ de collage instantané (visible en fallback caméra indisponible ou navigateur non supporté) */}
          {(status === 'unsupported' || status === 'camera-unavailable') && (
            <form onSubmit={handleManualSubmit} className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Collage instantané
                </label>
                {canReadClipboard && (
                  <button
                    type="button"
                    onClick={() => void handleClipboardPasteClick()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-copper transition-colors hover:text-ink cursor-pointer"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    Coller
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => {
                    setManualInput(e.target.value);
                    setManualError(null);
                  }}
                  onPaste={handleInputPaste}
                  placeholder={
                    isSession
                      ? 'Colle un lien /join/10H0 ou un code (10H0)'
                      : 'Colle un lien ami ou un code (CHLOE#5590)'
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 font-mono-num text-sm text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!parsedManualCode}
                  aria-label="Valider le code détecté"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {parsedManualCode && !manualError && (
                <p className="text-xs text-sage">
                  Code détecté : <strong className="font-mono-num">{parsedManualCode}</strong>
                </p>
              )}

              {manualError && (
                <p role="alert" className="text-xs text-coral">
                  {manualError}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
