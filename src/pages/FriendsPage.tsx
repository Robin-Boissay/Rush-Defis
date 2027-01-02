import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
import type { Friendship } from '../types';
import { computeGlobalStats } from '../lib/stats';
import { formatShortDate } from '../lib/format';
import { queryKeys } from '../lib/queryClient';
import { extractFriendCodeFromQr } from '../lib/qrParse';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { FriendCodeModal } from '../components/FriendCodeModal';
import { FriendsLeagueSection } from '../components/FriendsLeagueSection';
import { QrScannerModal } from '../components/QrScannerModal';

type FriendsTab = 'friends' | 'league';

function parseFriendsTab(raw: string | null): FriendsTab {
  return raw === 'league' ? 'league' : 'friends';
}

export function FriendsPage() {
  const { profile, isDemoMode } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const addFromQuery = searchParams.get('add');
  const activeTab = parseFriendsTab(searchParams.get('tab'));

  const [codeInput, setCodeInput] = useState(() => addFromQuery?.trim().toUpperCase() || '');
  const [friendSearch, setFriendSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [friendToRemove, setFriendToRemove] = useState<Friendship | null>(null);
  const [removing, setRemoving] = useState(false);

  const userId = profile?.id ?? '';

  const friendshipsQuery = useQuery({
    queryKey: queryKeys.friendships(userId),
    queryFn: () => dataService.listFriendships(userId),
    enabled: Boolean(profile),
  });

  const sessionsQuery = useQuery({
    queryKey: queryKeys.mySessions(userId),
    queryFn: () => dataService.listMySessions(userId),
    enabled: Boolean(profile),
  });

  const friendships = friendshipsQuery.data ?? [];
  const bundles = sessionsQuery.data ?? [];
  const loading = friendshipsQuery.isLoading || sessionsQuery.isLoading;

  useEffect(() => {
    if (addFromQuery) {
      setCodeInput(addFromQuery.trim().toUpperCase());
      setSearchParams({}, { replace: true });
    }
  }, [addFromQuery, setSearchParams]);

  const setActiveTab = (tab: FriendsTab) => {
    if (tab === 'friends') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: 'league' }, { replace: true });
    }
  };

  const notifyFriendsUpdated = () => {
    window.dispatchEvent(new CustomEvent('rush-defis-friends-update'));
  };

  const invalidateFriendsData = async (currentUserId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.friendships(currentUserId) }),
      queryClient.invalidateQueries({ queryKey: ['friendsLeague', currentUserId] }),
    ]);
  };

  const submitFriendCode = async (rawCode: string) => {
    const cleanCode = extractFriendCodeFromQr(rawCode) ?? rawCode.trim().toUpperCase();
    if (!profile || !cleanCode || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await dataService.sendFriendRequest(profile.id, cleanCode);
      setCodeInput('');
      setFeedback({
        type: 'ok',
        text: isDemoMode
          ? `Ami ajouté à ta liste (${cleanCode}) !`
          : `Demande d’ami envoyée à ${cleanCode} !`,
      });
      await invalidateFriendsData(profile.id);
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

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitFriendCode(codeInput);
  };

  const handleQrDetected = (scannedFriendCode: string) => {
    setQrScannerOpen(false);
    setCodeInput(scannedFriendCode);
    void submitFriendCode(scannedFriendCode);
  };

  const handleRespond = async (id: string, accept: boolean) => {
    if (!profile) return;
    await dataService.respondFriendRequest(id, accept);
    await invalidateFriendsData(profile.id);
    notifyFriendsUpdated();
  };

  const handleConfirmRemove = async () => {
    if (!profile || !friendToRemove) return;
    setRemoving(true);
    try {
      await dataService.removeFriendship(friendToRemove.id);
      setFriendToRemove(null);
      await invalidateFriendsData(profile.id);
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
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            {loading
              ? 'RÉSEAU'
              : `RÉSEAU · ${accepted.length} AMI${accepted.length > 1 ? 'S' : ''}`}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Mes Amis
          </h1>
          <p className="text-sm text-ink-secondary">
            Ajoute tes amis, suis votre bilan en duo et lance une session en 1 clic.
          </p>
        </div>

        {/* Mon code ami + QR */}
        <div className="flex items-center gap-2 self-start sm:self-end">
          <button
            type="button"
            onClick={() => void copyMyCode()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-hairline-strong bg-surface px-3.5 text-sm transition-colors hover:bg-surface-elevated cursor-pointer"
          >
            <span className="text-xs text-ink-secondary">Mon code :</span>
            <span className="font-mono-num font-bold text-ink">{profile.friend_code}</span>
            {copiedCode ? (
              <Check className="h-4 w-4 text-sage" />
            ) : (
              <Copy className="h-4 w-4 text-ink-muted" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            title="Afficher mon QR code ami"
            aria-label="Afficher mon QR code ami"
          >
            <QrCode className="h-4 w-4 text-copper" />
            <span className="hidden sm:inline">QR</span>
          </button>
        </div>
      </header>

      {/* Navigation par onglets soulignés */}
      <div
        role="tablist"
        aria-label="Sections amis et ligue"
        className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-hairline"
      >
        {(
          [
            { key: 'friends', label: 'Mes Amis', icon: Users },
            { key: 'league', label: 'Ligue', icon: Trophy },
          ] as const
        ).map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(key)}
              className={`relative inline-flex items-center gap-1.5 pb-3 pt-1 px-0.5 font-display text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/60 focus-visible:rounded-sm ${
                isActive ? 'text-ink' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-copper' : 'text-ink-muted'}`}
              />
              <span>{label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-copper"
                />
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'league' ? (
        <FriendsLeagueSection
          userId={profile.id}
          acceptedFriendsCount={accepted.length}
          onGoToFriends={() => setActiveTab('friends')}
        />
      ) : (
        <>
      {/* Formulaire ajout par code ami */}
      <form
        onSubmit={(e) => void handleAddFriend(e)}
        className="rounded-xl border border-hairline bg-surface p-4 sm:p-5"
      >
        <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Ajouter un ami par Code Ami
        </label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Ex : CHLOE#5590"
              className="w-full rounded-lg border border-hairline bg-canvas py-2.5 pl-10 pr-4 font-mono-num text-sm text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-ink/45 focus:outline-none"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              disabled={submitting}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-4 py-2.5 font-display text-sm font-bold text-ink transition-colors hover:bg-surface-elevated disabled:opacity-40 cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-copper" />
              Scanner
            </button>
            <button
              type="submit"
              disabled={submitting || !codeInput.trim()}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-ink px-5 py-2.5 font-display text-sm font-bold text-canvas transition-colors hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              Ajouter
            </button>
          </div>
        </div>

        {feedback && (
          <p
            className={`mt-2.5 text-xs ${
              feedback.type === 'ok' ? 'text-sage' : 'text-coral'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>

      {/* Demandes reçues */}
      {incoming.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-steel">
            Demandes reçues ({incoming.length})
          </h2>
          <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-steel/35 bg-surface">
            {incoming.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={f.friend?.display_name || 'Ami'} src={f.friend?.avatar_url} />
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold text-ink">
                      {f.friend?.display_name || 'Joueur'}
                    </p>
                    <p className="font-mono-num text-xs text-ink-muted">{f.friend?.friend_code}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRespond(f.id, true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-ink px-3 py-1.5 font-display text-xs font-bold text-canvas transition-colors hover:bg-white cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accepter
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespond(f.id, false)}
                    className="rounded-lg border border-hairline p-1.5 text-ink-secondary transition-colors hover:border-coral/35 hover:bg-coral-soft hover:text-coral cursor-pointer"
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
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Amis enregistrés ({accepted.length})
          </h2>

          {accepted.length >= 3 && (
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Filtrer mes amis..."
                className="w-full rounded-lg border border-hairline bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none"
              />
            </div>
          )}
        </div>

        {loading ? (
          <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-sm text-ink-muted">
            Chargement...
          </div>
        ) : accepted.length === 0 ? (
          <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-ink-muted" />
            <p className="mt-2 text-sm font-medium text-ink">Aucun ami enregistré pour l’instant</p>
            <p className="mt-1 text-xs text-ink-muted">
              Partage ton code <span className="font-mono-num font-semibold text-ink">{profile.friend_code}</span> ou invite-les par lien de session.
            </p>
          </div>
        ) : filteredAccepted.length === 0 ? (
          <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 p-8 text-center text-xs text-ink-secondary">
            Aucun ami ne correspond à « {friendSearch} ».
          </div>
        ) : (
          <div className="divide-y divide-hairline border-y border-hairline">
            {filteredAccepted.map((f) => {
              const duo = f.friend ? friendStatsMap.get(f.friend.id) : undefined;
              return (
                <div
                  key={f.id}
                  className="rounded-lg px-2 py-4 transition-colors hover:bg-surface/60 space-y-2.5"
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
                            <p className="truncate font-display text-sm font-bold text-ink transition-colors group-hover:text-copper">
                              {f.friend.display_name}
                            </p>
                            <UserCheck className="h-3.5 w-3.5 text-sage shrink-0" />
                          </div>
                          <p className="font-mono-num text-xs text-ink-muted">{f.friend.friend_code}</p>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name="Ami" src={null} />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold text-ink">Joueur</p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      {f.friend && (
                        <button
                          type="button"
                          onClick={() => navigate(`/sessions/new?invite=${encodeURIComponent(f.friend!.id)}`)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-2.5 py-1.5 font-display text-xs font-bold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
                          title={`Créer une session avec ${f.friend.display_name}`}
                        >
                          <Swords className="h-3.5 w-3.5 text-copper" />
                          Défier
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFriendToRemove(f)}
                        className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-coral-soft hover:text-coral cursor-pointer"
                        title="Retirer des amis"
                        aria-label={`Retirer ${f.friend?.display_name || 'cet ami'}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Mini bilan duo + accès profil */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pl-[52px] text-xs">
                    {duo ? (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink-secondary">
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="h-3 w-3 text-copper" />
                          <strong className="font-mono-num text-ink">{duo.sessionsTogether}</strong> session
                          {duo.sessionsTogether > 1 ? 's' : ''} ensemble ·{' '}
                          <strong className="font-mono-num text-sage">
                            {duo.avgCompletionTogether}%
                          </strong>{' '}
                          réussite
                        </span>
                        <span className="font-mono-num text-[11px] text-ink-muted">
                          · Dernière : {formatShortDate(duo.lastPlayedAt)}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Aucune session jouée ensemble pour le moment.
                      </p>
                    )}

                    {f.friend && (
                      <Link
                        to={`/friends/${encodeURIComponent(f.friend.id)}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
                      >
                        <span>Voir le profil</span>
                        <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Demandes envoyées */}
      {outgoing.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Demandes envoyées ({outgoing.length})
          </h2>
          <div className="divide-y divide-hairline border-y border-hairline">
            {outgoing.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={f.friend?.display_name || 'Ami'} src={f.friend?.avatar_url} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {f.friend?.display_name || 'Joueur'}
                    </p>
                    <p className="text-xs text-steel">En attente de réponse</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRespond(f.id, false)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-coral-soft hover:text-coral cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
        </>
      )}

      <FriendCodeModal
        open={qrOpen}
        displayName={profile.display_name}
        friendCode={profile.friend_code}
        onClose={() => setQrOpen(false)}
      />

      <QrScannerModal
        mode="friend"
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onDetected={handleQrDetected}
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
