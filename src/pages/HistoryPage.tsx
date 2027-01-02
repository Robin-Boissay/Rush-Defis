import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Bookmark,
  Camera,
  Clock,
  Filter,
  History as HistoryIcon,
  Search,
  Swords,
  Timer,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Profile, SessionMode, SessionSummary } from '../types';
import {
  getSessionElapsedSeconds,
  hasSessionTimeLimit,
  isTimeRaceSession,
} from '../lib/stats';
import { filterAndSortSessionSummaries, type HistorySortKey } from '../lib/recapExport';
import { formatHumanDuration, formatShortDate } from '../lib/format';
import { queryKeys } from '../lib/queryClient';
import { Avatar } from '../components/Avatar';
import { SessionTemplateActions } from '../components/SessionTemplateActions';

const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coopératif',
  competitive_solo: 'Compétitif Solo',
  competitive_teams: 'Équipes',
};

export function HistoryPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | SessionMode>('all');
  const [friendFilter, setFriendFilter] = useState<string>('all');
  const [templatesOnly, setTemplatesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<HistorySortKey>('newest');

  const userId = profile?.id ?? '';
  const { data: summaries = [], isLoading: loading } = useQuery({
    queryKey: queryKeys.sessionSummaries(userId),
    queryFn: () => dataService.listSessionSummaries(userId),
    enabled: Boolean(profile),
  });

  if (!profile) return null;

  const handleTemplateChange = (sessionId: string, isTemplate: boolean) => {
    queryClient.setQueryData<SessionSummary[]>(queryKeys.sessionSummaries(profile.id), (prev) =>
      prev
        ? prev.map((s) =>
            s.session.id === sessionId
              ? { ...s, session: { ...s.session, is_template: isTemplate } }
              : s,
          )
        : prev,
    );
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.mySessions(profile.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.templates(profile.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.sessionBundle(sessionId) }),
    ]);
  };

  // Liste unique de toutes les personnes avec qui on a joué
  const teammateMap = new Map<string, Profile>();
  for (const s of summaries) {
    for (const p of s.participants) {
      if (p.user_id !== profile.id && p.profile) {
        teammateMap.set(p.user_id, p.profile);
      }
    }
  }
  const teammates = Array.from(teammateMap.values());
  const templatesCount = summaries.filter((s) => Boolean(s.session.is_template)).length;

  const filtered = filterAndSortSessionSummaries(summaries, {
    searchQuery,
    modeFilter,
    friendFilter,
    templatesOnly,
    sortBy,
  });

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    modeFilter !== 'all' ||
    friendFilter !== 'all' ||
    templatesOnly;

  const resetFilters = () => {
    setSearchQuery('');
    setModeFilter('all');
    setFriendFilter('all');
    setTemplatesOnly(false);
  };

  // Résumé rapide sur les sessions affichées
  const subsetAvgCompletion =
    filtered.length > 0
      ? Math.round(
          filtered.reduce((acc, s) => acc + s.overallCompletionPct, 0) / filtered.length,
        )
      : 0;
  const subsetHours =
    Math.round(
      (filtered.reduce((acc, s) => acc + getSessionElapsedSeconds(s.session), 0) / 3600) * 10,
    ) / 10;
  const subsetPhotos = filtered.reduce((acc, s) => acc + s.photoCount, 0);

  return (
    <div className="space-y-6">
      {/* En-tête éditorial */}
      <header className="space-y-1.5">
        <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
          {loading
            ? 'ARCHIVES'
            : `ARCHIVES · ${summaries.length} SESSION${summaries.length > 1 ? 'S' : ''}`}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
          Historique des sessions
        </h1>
        <p className="text-sm text-ink-secondary">
          Retrouve tous vos anciens défis, les participants présents, les photos souvenirs et les bilans.
        </p>
      </header>

      {/* Recherche, Filtres & Tri */}
      <div className="space-y-3 rounded-xl border border-hairline bg-surface p-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par titre, défi ou ami..."
              className="w-full rounded-lg border border-hairline bg-canvas py-2 pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ArrowUpDown className="h-3.5 w-3.5 text-ink-muted" />
            <select
              aria-label="Trier les sessions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as HistorySortKey)}
              className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-ink/45 focus:outline-none"
            >
              <option value="newest">Plus récentes</option>
              <option value="oldest">Plus anciennes</option>
              <option value="completion_desc">Meilleure complétion</option>
              <option value="duration_desc">Plus longues</option>
              <option value="photos_desc">Plus de photos</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <Filter className="h-3.5 w-3.5 text-ink-muted" />
            Filtres :
          </div>

          <select
            aria-label="Filtrer par mode"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'all' | SessionMode)}
            className="max-w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink focus:border-ink/45 focus:outline-none"
          >
            <option value="all">Tous les modes</option>
            <option value="coop">Coopératif</option>
            <option value="competitive_solo">Compétitif Solo</option>
            <option value="competitive_teams">Compétitif Équipes</option>
          </select>

          <select
            aria-label="Filtrer par ami"
            value={friendFilter}
            onChange={(e) => setFriendFilter(e.target.value)}
            className="max-w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink focus:border-ink/45 focus:outline-none"
          >
            <option value="all">Avec n’importe quel ami</option>
            {teammates.map((t) => (
              <option key={t.id} value={t.id}>
                Avec {t.display_name}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={templatesOnly}
            onClick={() => setTemplatesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              templatesOnly
                ? 'border-copper/45 bg-copper-soft text-copper'
                : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${templatesOnly ? 'fill-current' : ''}`} />
            Modèles{templatesCount > 0 ? ` (${templatesCount})` : ''}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
            >
              <X className="h-3 w-3" />
              Réinitialiser
            </button>
          )}

          <span className="ml-auto font-mono-num text-xs text-ink-muted">
            {filtered.length} session{filtered.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Mini bandeau stats de la sélection */}
      {!loading && filtered.length > 0 && (
        <div className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
          <div className="px-3.5 py-3">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Complétion moy.
            </p>
            <p className="mt-0.5 font-mono-num text-lg font-bold text-sage">
              {subsetAvgCompletion}%
            </p>
          </div>
          <div className="px-3.5 py-3">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Heures jouées
            </p>
            <p className="mt-0.5 font-mono-num text-lg font-bold text-ink">{subsetHours}h</p>
          </div>
          <div className="px-3.5 py-3">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Photos souvenirs
            </p>
            <p className="mt-0.5 font-mono-num text-lg font-bold text-copper">{subsetPhotos}</p>
          </div>
        </div>
      )}

      {/* Liste */}
      {loading ? (
        <div className="rounded-xl border border-hairline bg-surface p-10 text-center text-sm text-ink-muted">
          Chargement de l’historique...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 p-10 text-center space-y-3">
          <HistoryIcon className="mx-auto h-8 w-8 text-ink-muted" />
          <p className="text-sm text-ink-secondary">Aucune session ne correspond à ces filtres.</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-hairline border-y border-hairline">
          {filtered.map((summary) => {
            const {
              session,
              participants,
              challengesCount,
              photoCount,
              mvpName,
              overallCompletionPct,
              completedChallengesCount,
              totalChallengeInstances,
            } = summary;
            const elapsed = getSessionElapsedSeconds(session);
            const isHost = session.host_id === profile.id;

            return (
              <div
                key={session.id}
                onClick={() => navigate(`/sessions/${session.id}`)}
                className="group rounded-lg px-2 py-5 transition-colors hover:bg-surface/65 cursor-pointer"
              >
                <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-semibold ${
                          session.status === 'completed'
                            ? 'border-hairline bg-surface-elevated text-ink-secondary'
                            : 'border-sage/35 bg-sage-soft text-sage'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            session.status === 'completed' ? 'bg-ink-muted' : 'bg-sage'
                          }`}
                        />
                        {session.status === 'completed' ? 'Terminée' : 'En cours'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-elevated px-2 py-0.5 text-[11px] text-ink-secondary">
                        {session.mode === 'coop' ? (
                          <Users className="h-3 w-3 text-ink-muted" />
                        ) : isTimeRaceSession(session) ? (
                          <Timer className="h-3 w-3 text-sage" />
                        ) : (
                          <Swords className="h-3 w-3 text-ink-muted" />
                        )}
                        {isTimeRaceSession(session) ? 'Solo · Au chrono' : MODE_LABELS[session.mode]}
                      </span>
                      {session.is_template && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-copper/45 bg-copper-soft px-2 py-0.5 text-[11px] font-semibold text-copper">
                          <Bookmark className="h-3 w-3 fill-current" />
                          Modèle
                        </span>
                      )}
                      <span className="font-mono-num text-[11px] text-ink-muted">
                        {formatShortDate(session.started_at || session.created_at)}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-bold tracking-tight text-ink transition-colors group-hover:text-copper">
                      {session.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Clock className="h-3.5 w-3.5 text-ink-muted" />
                        {hasSessionTimeLimit(session)
                          ? `${formatHumanDuration(elapsed)} / ${formatHumanDuration(session.duration_seconds)}`
                          : formatHumanDuration(elapsed)}
                      </span>
                      <span>{challengesCount} défis</span>
                      {photoCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-ink-secondary">
                          <Camera className="h-3.5 w-3.5 text-copper" />
                          {photoCount} photo{photoCount > 1 ? 's' : ''}
                        </span>
                      )}
                      {mvpName && (
                        <span className="inline-flex items-center gap-1 text-copper">
                          <Trophy className="h-3.5 w-3.5" />
                          {isTimeRaceSession(session) ? 'Vainqueur' : 'MVP'} : {mvpName}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right score */}
                  <div className="flex items-baseline justify-between sm:flex-col sm:items-end gap-1 shrink-0">
                    <p
                      className={`font-mono-num text-2xl font-bold leading-none ${
                        overallCompletionPct >= 80 ? 'text-sage' : 'text-ink'
                      }`}
                    >
                      {overallCompletionPct}%
                    </p>
                    <p className="font-mono-num text-xs text-ink-muted">
                      {completedChallengesCount}/{totalChallengeInstances} objectifs
                    </p>
                  </div>
                </div>

                {/* Participants & actions modèles/relance */}
                <div className="mt-3.5 flex flex-col gap-3 pt-3 border-t border-hairline/70 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      Avec :
                    </span>
                    {participants.map((p) => (
                      <div
                        key={p.id}
                        className="inline-flex items-center gap-1.5 text-xs text-ink-secondary"
                      >
                        <Avatar
                          name={p.profile?.display_name || 'Ami'}
                          src={p.profile?.avatar_url}
                          size="xs"
                        />
                        <span className="text-ink">{p.profile?.display_name || 'Joueur'}</span>
                        {p.team_name && (
                          <span className="font-mono-num text-[10px] text-steel">
                            ({p.team_name})
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="shrink-0">
                    <SessionTemplateActions
                      session={session}
                      isHost={isHost}
                      compact
                      onTemplateChange={(next) => handleTemplateChange(session.id, next)}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
