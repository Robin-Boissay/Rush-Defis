import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, ClipboardPaste, Loader2, QrCode, Sparkles, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { parseInviteCode } from '../lib/inviteCode';
import { QrScannerModal } from '../components/QrScannerModal';

const QUICK_TEAMS = ['Équipe A', 'Équipe B', 'Équipe C'];
const DEMO_CODES = [
  { code: '10H0', label: 'Marathon 10h (Live)' },
  { code: 'AUT1', label: 'Édition Automne' },
  { code: 'CLSH', label: 'Clash Équipes 6h' },
];

export function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const { profile, isDemoMode } = useAuth();
  const navigate = useNavigate();
  const [inviteCode, setInviteCode] = useState(code || '');
  const [teamName, setTeamName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);

  useEffect(() => {
    if (code && profile) {
      setBusy(true);
      dataService
        .joinSessionByCode(profile.id, code)
        .then((sessionId) => navigate(`/sessions/${sessionId}`, { replace: true }))
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Code invalide.');
          setBusy(false);
        });
    }
  }, [code, profile, navigate]);

  const parsedCode = parseInviteCode(inviteCode);
  const showDetectedHint = Boolean(parsedCode) && parsedCode !== inviteCode.trim().toUpperCase();
  const canPaste =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard) &&
    typeof navigator.clipboard.readText === 'function';

  const handlePaste = async () => {
    if (!canPaste) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setInviteCode(text.trim());
        setError(null);
      }
    } catch {
      // Permission presse-papiers refusée
    }
  };

  const joinWithCode = async (targetCode: string) => {
    if (!profile || !targetCode || busy) return;
    setBusy(true);
    setError(null);
    try {
      const sessionId = await dataService.joinSessionByCode(
        profile.id,
        targetCode,
        teamName.trim() || undefined,
      );
      navigate(`/sessions/${sessionId}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de rejoindre cette session.');
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedCode) return;
    await joinWithCode(parsedCode);
  };

  const handleQrDetected = (scannedCode: string) => {
    setQrScannerOpen(false);
    setInviteCode(scannedCode);
    void joinWithCode(scannedCode);
  };

  return (
    <div className="mx-auto max-w-md py-6 space-y-5">
      <div className="rounded-xl border border-hairline bg-surface p-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
          <Users className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-ink">
          Rejoindre une session
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Colle le code (ex : <span className="font-mono-num text-ink">10H0</span>) ou le lien
          complet partagé par ton ami.
        </p>

        <form onSubmit={(e) => void handleJoin(e)} className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Code ou lien d’invitation
              </label>
              {canPaste && (
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-copper hover:text-ink transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Coller
                </button>
              )}
            </div>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value);
                setError(null);
              }}
              placeholder="Ex : 10H0 ou lien https://..."
              className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-4 py-3 font-mono-num text-base tracking-wider text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
            {showDetectedHint && (
              <p className="mt-1.5 text-xs text-sage">
                Code détecté : <strong className="font-mono-num">{parsedCode}</strong>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Équipe (optionnel, si mode équipes)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEAMS.map((team) => {
                const selected = teamName === team;
                return (
                  <button
                    key={team}
                    type="button"
                    onClick={() => setTeamName(selected ? '' : team)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-steel/45 bg-steel-soft text-steel'
                        : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                    }`}
                  >
                    {team}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Ou un nom d’équipe personnalisé..."
              className="w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-coral/35 bg-coral-soft px-3.5 py-2.5 text-xs text-coral"
            >
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={busy || !parsedCode}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-3 font-display text-sm font-bold text-canvas transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-40 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Rejoindre la session
            </button>

            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-4 py-2.5 font-display text-sm font-bold text-ink transition-colors hover:bg-surface-elevated active:scale-[0.99] disabled:opacity-40 cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-copper" />
              Scanner un QR code
            </button>
          </div>
        </form>
      </div>

      {isDemoMode && (
        <div className="rounded-xl border border-hairline bg-surface p-4 space-y-3">
          <p className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-copper" />
            Codes disponibles en Mode Démo
          </p>
          <div className="flex flex-wrap gap-2">
            {DEMO_CODES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setInviteCode(item.code);
                  setError(null);
                }}
                className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-left transition-colors hover:border-hairline-strong hover:bg-surface-elevated cursor-pointer"
              >
                <p className="font-mono-num text-xs font-bold text-ink">{item.code}</p>
                <p className="text-[11px] text-ink-muted">{item.label}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <QrScannerModal
        mode="session"
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
