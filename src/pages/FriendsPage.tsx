import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronRight,
  Copy,
  QrCode,
  Search,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Friendship, SessionBundle } from '../types';
import { computeGlobalStats } from '../lib/stats';
import { formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { FriendCodeModal } from '../components/FriendCodeModal';

export function FriendsPage() {
  const { profile, isDemoMode } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const addFromQuery = searchParams.get('add');

  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [codeInput, setCodeInput] = useState(() => addFromQuery?.trim().toUpperCase() || '');
  const [friendSearch, setFriendSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [friendToRemove, setFriendToRemove] = useState<Friendship | null>(null);
  const [removing, setRemoving] = useState(false);

  const loadFriends = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [list, mySessions] = await Promise.all([
        dataService.listFriendships(profile.id),
        dataService.listMySessions(profile.id),
      ]);
      setFriendships(list);
      setBundles(mySessions);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  useEffect(() => {
    if (addFromQuery) {
      setCodeInput(addFromQuery.trim().toUpperCase());
      setSearchParams({}, { replace: true });
    }
  }, [addFromQuery, setSearchParams]);

  const notifyFriendsUpdated = () => {
    window.dispatchEvent(new CustomEvent('rush-defis-friends-update'));
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !codeInput.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await dataService.sendFriendRequest(profile.id, codeInput);
      setCodeInput('');
      setFeedback({
        type: 'ok',
        text: isDemoMode ? 'Ami ajouté à ta liste !' : 'Demande d’ami envoyée !',
      });
      await loadFriends();
      notifyFriendsUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible d’ajouter cet ami.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (id: string, accept: boolean) => {
    await dataService.respondFriendRequest(id, accept);
    await loadFriends();
    notifyFriendsUpdated();
  };

  const handleConfirmRemove = async () => {
    if (!friendToRemove) return;
    setRemoving(true);
    try {
      await dataService.removeFriendship(friendToRemove.id);
      setFriendToRemove(null);
      await loadFriends();
      notifyFriendsUpdated();
    } finally {
      setRemoving(false);
    }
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

  const globalStats = computeGlobalStats(profile.id, bundles);
  const friendStatsMap = new Map(globalStats.friendStats.map((fs) => [fs.friend.id, fs]));

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const incoming = friendships.filter((f) => f.status === 'pending' && f.addressee_id === profile.id);
  const outgoing = friendships.filter((f) => f.status === 'pending' && f.requester_id === profile.id);

  const normalizedSearch = friendSearch.trim().toLowerCase();
  const filteredAccepted = normalizedSearch
    ? accepted.filter((f) => {
        const hay = `${f.friend?.display_name || ''} ${f.friend?.friend_code || ''}`.toLowerCase();
        return hay.includes(normalizedSearch);
      })
    : accepted;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-100">Mes Amis</h1>
          <p className="text-sm text-zinc-400">
            Ajoute tes amis, suis votre bilan en duo et lance une session en 1 clic.
          </p>
        </div>

        {/* Mon code ami + QR */}
        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => void copyMyCode()}
            className="inline-flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm hover:border-zinc-700 transition-colors cursor-pointer"
          >
            <span className="text-xs text-zinc-400">Mon code :</span>
            <span className="font-mono-num font-bold text-emerald-400">{profile.friend_code}</span>
            {copiedCode ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4 text-zinc-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
            title="Afficher mon QR code ami"
            aria-label="Afficher mon QR code ami"
          >
            <QrCode className="h-4 w-4 text-emerald-400" />
            <span className="hidden sm:inline">QR</span>
          </button>
        </div>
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
                    aria-label="Refuser la demande"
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Amis enregistrés ({accepted.length})
          </h2>

          {accepted.length >= 3 && (
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Filtrer mes amis..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          )}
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
        ) : filteredAccepted.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center text-xs text-zinc-400">
            Aucun ami ne correspond à « {friendSearch} ».
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredAccepted.map((f) => {
              const duo = f.friend ? friendStatsMap.get(f.friend.id) : undefined;
              return (
                <div
                  key={f.id}
                  className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    {f.friend ? (
                      <Link
                        to={`/friends/${encodeURIComponent(f.friend.id)}`}
                        className="group flex items-center gap-3 min-w-0 flex-1"
                      >
                        <Avatar name={f.friend.display_name} src={f.friend.avatar_url} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors">
                              {f.friend.display_name}
                            </p>
                            <UserCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          </div>
                          <p className="font-mono-num text-xs text-zinc-500">{f.friend.friend_code}</p>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name="Ami" src={null} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-100">Joueur</p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      {f.friend && (
                        <button
                          type="button"
                          onClick={() => navigate(`/sessions/new?invite=${encodeURIComponent(f.friend!.id)}`)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          title={`Créer une session avec ${f.friend.display_name}`}
                        >
                          <Swords className="h-3.5 w-3.5" />
                          Défier
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFriendToRemove(f)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Retirer des amis"
                        aria-label={`Retirer ${f.friend?.display_name || 'cet ami'}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Mini bilan duo */}
                  {duo ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-zinc-300">
                        <Trophy className="h-3 w-3 text-amber-400" />
                        <strong>{duo.sessionsTogether}</strong> session
                        {duo.sessionsTogether > 1 ? 's' : ''} ensemble ·{' '}
                        <strong className="font-mono-num text-emerald-400">
                          {duo.avgCompletionTogether}%
                        </strong>{' '}
                        réussite
                      </span>
                      <span className="text-zinc-500">
                        Dernière : {formatShortDate(duo.lastPlayedAt)}
                      </span>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-zinc-800/60 bg-zinc-950/40 px-3 py-2 text-[11px] text-zinc-500">
                      Aucune session jouée ensemble pour le moment.
                    </p>
                  )}

                  {f.friend && (
                    <Link
                      to={`/friends/${encodeURIComponent(f.friend.id)}`}
                      className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
                    >
                      <span>Voir le profil</span>
                      <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                    </Link>
                  )}
                </div>
              );
            })}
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

      <FriendCodeModal
        open={qrOpen}
        displayName={profile.display_name}
        friendCode={profile.friend_code}
        onClose={() => setQrOpen(false)}
      />

      <ConfirmModal
        open={Boolean(friendToRemove)}
        title="Retirer cet ami ?"
        description={`Retirer ${friendToRemove?.friend?.display_name || 'ce joueur'} de ta liste d’amis ? Vous pourrez toujours vous ré-ajouter via vos codes amis.`}
        confirmLabel="Retirer"
        variant="danger"
        loading={removing}
        onCancel={() => {
          if (!removing) setFriendToRemove(null);
        }}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
