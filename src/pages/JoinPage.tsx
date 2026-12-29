import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Loader2, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';

export function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [inviteCode, setInviteCode] = useState(code || '');
  const [teamName, setTeamName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !inviteCode.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const sessionId = await dataService.joinSessionByCode(
        profile.id,
        inviteCode,
        teamName.trim() || undefined,
      );
      navigate(`/sessions/${sessionId}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de rejoindre cette session.');
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
          <Users className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-zinc-100">Rejoindre une session</h1>
        <p className="mt-1 text-sm text-zinc-400">Entre le code partagé par ton ami (ex: RUSH-10H0).</p>

        <form onSubmit={(e) => void handleJoin(e)} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Code de session
            </label>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="RUSH-XXXX"
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 font-mono-num text-lg uppercase tracking-widest text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Équipe (optionnel, si mode équipes)
            </label>
            <input
              type="text"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Ex : Équipe A"
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !inviteCode.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Rejoindre la session
          </button>
        </form>
      </div>
    </div>
  );
}
