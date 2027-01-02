import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { parseInviteCode } from '../lib/inviteCode';

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  sessionTitle: string;
  inviteCode: string;
}

export function InviteModal({ open, onClose, sessionTitle, inviteCode }: InviteModalProps) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const displayCode = parseInviteCode(inviteCode) || inviteCode;
  const inviteUrl = `${window.location.origin}/join/${encodeURIComponent(displayCode)}`;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyText = async (value: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Fallback silencieux
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `Rejoins « ${sessionTitle} » sur RushDéfis`,
        text: `Rejoins ma session RushDéfis avec le code ${displayCode} !`,
        url: inviteUrl,
      });
    } catch {
      // Partage annulé par l'utilisateur
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inviter des amis"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-hairline-strong bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink">Inviter des amis</h2>
            <p className="mt-0.5 text-sm text-ink-secondary">{sessionTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d’invitation"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Code court */}
        <div className="mt-5 rounded-xl border border-hairline bg-canvas p-4 text-center">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Code de session
          </p>
          <p className="mt-1 font-mono-num text-3xl font-bold tracking-widest text-sage">
            {displayCode}
          </p>
          <button
            type="button"
            onClick={() => void copyText(displayCode, 'code')}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-elevated transition-colors cursor-pointer"
          >
            {copied === 'code' ? (
              <Check className="h-3.5 w-3.5 text-sage" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied === 'code' ? 'Code copié !' : 'Copier le code'}
          </button>
        </div>

        {/* QR Code */}
        <div className="mt-4 flex flex-col items-center rounded-xl border border-hairline bg-canvas p-4">
          <div className="rounded-lg border border-hairline bg-white p-3">
            <QRCodeSVG value={inviteUrl} size={148} level="M" />
          </div>
          <p className="mt-2.5 text-xs text-ink-secondary">
            Scannez pour rejoindre directement la session
          </p>
        </div>

        {/* Lien direct + Partage natif */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => void copyText(inviteUrl, 'link')}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 font-display text-sm font-bold text-canvas hover:bg-white transition-colors cursor-pointer"
          >
            {copied === 'link' ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {copied === 'link' ? 'Lien copié !' : 'Copier le lien d’invitation'}
          </button>

          {canNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-elevated transition-colors cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
              Partager
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
