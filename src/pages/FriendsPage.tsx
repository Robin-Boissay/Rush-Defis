import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Search, Trash2, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Friendship } from '../types';
import { Avatar } from '../components/Avatar';

export function FriendsPage() {
  const { profile, isDemoMode } = useAuth();
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [loading, setLoading] = useState(true);
  const [codeInput, setCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadFriends = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const list = await dataService.listFriendships(profile.id);
      setFriendships(list);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !codeInput.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await dataService.sendFriendRequest(profile.id, codeInput);
      setCodeInput('');
      setFeedback({ type: 'ok', text: isDemoMode ? 'Ami ajouté à ta liste !' : 'Demande d’ami envoyée !' });
      await loadFriends();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Impossible d’ajouter cet ami.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (id: string, accept: boolean) => {
    await dataService.respondFriendRequest(id, accept);
    await loadFriends();
  };

  const copyMyCode = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.friend_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  if (!profile) return null;

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const incoming = friendships.filter((f) => f.status === 'pending' && f.addressee_id === profile.id);
  const outgoing = friendships.filter((f) => f.status === 'pending' && f.requester_id === profile.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-100">Mes Amis</h1>
          <p className="text-sm text-zinc-400">
            Ajoute tes amis pour les inviter en 1 clic dans tes prochaines sessions.
          </p>
        </div>

        {/* Mon code ami */}
        <button
          type="button"
          onClick={() => void copyMyCode()}
          className="inline-flex items-center gap-2.5 self-start rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm hover:border-zinc-700 transition-colors cursor-pointer"
        >
          <span className="text-xs text-zinc-400">Mon code :</span>
          <span className="font-mono-num font-bold text-emerald-400">{profile.friend_code}</span>
          {copiedCode ? (
            <Check className="h-4 w-4 text-emerald-400" />
          ) : (
            <Copy className="h-4 w-4 text-zinc-500" />
          )}
        </button>
      </div>

      {/* Formulaire ajout par code ami */}
      <form
        onSubmit={(e) => void handleAddFriend(e)}
        className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 sm:p-5"
      >
        <label className="block text-sm font-medium text-zinc-200">Ajouter un ami par Code Ami</label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Ex : CHLOE#5590"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !codeInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Ajouter
          </button>
        </div>

        {feedback && (
          <p
            className={`mt-2.5 text-xs ${
              feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>

      {/* Demandes reçues */}
      {incoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Demandes reçues ({incoming.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {incoming.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-zinc-900/70 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={f.friend?.display_name || 'Ami'} src={f.friend?.avatar_url} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-100">
                      {f.friend?.display_name || 'Joueur'}
                    </p>
                    <p className="font-mono-num text-xs text-zinc-500">{f.friend?.friend_code}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleRespond(f.id, true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accepter
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespond(f.id, false)}
                    className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                    title="Refuser"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Liste des amis confirmés */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Amis enregistrés ({accepted.length})
          </h2>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-8 text-center text-sm text-zinc-500">
            Chargement...
          </div>
        ) : accepted.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-zinc-600" />
            <p className="mt-2 text-sm font-medium text-zinc-300">Aucun ami enregistré pour l’instant</p>
            <p className="mt-1 text-xs text-zinc-500">
              Partage ton code <span className="font-mono-num text-emerald-400">{profile.friend_code}</span> ou invite-les par lien de session.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {accepted.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={f.friend?.display_name || 'Ami'} src={f.friend?.avatar_url} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        {f.friend?.display_name || 'Joueur'}
                      </p>
                      <UserCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    </div>
                    <p className="font-mono-num text-xs text-zinc-500">{f.friend?.friend_code}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRespond(f.id, false)}
                  className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 transition-colors cursor-pointer"
                  title="Retirer des amis"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Demandes envoyées */}
      {outgoing.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Demandes envoyées ({outgoing.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {outgoing.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={f.friend?.display_name || 'Ami'} src={f.friend?.avatar_url} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-300">
                      {f.friend?.display_name || 'Joueur'}
                    </p>
                    <p className="text-xs text-zinc-500">En attente de réponse</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRespond(f.id, false)}
                  className="text-xs text-zinc-500 hover:text-rose-400 cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
