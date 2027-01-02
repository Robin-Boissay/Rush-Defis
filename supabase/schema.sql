-- ============================================================================
-- RushDéfis — Schéma SQL complet Supabase (100% Gratuit, Sécurisé RLS)
-- À exécuter dans : Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  friend_code text unique not null,
  featured_highlights jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists featured_highlights jsonb not null default '[]'::jsonb;

-- Générateur de code ami unique (ex: ALEX#4821)
create or replace function public.generate_friend_code(base_name text)
returns text
language plpgsql
as $$
declare
  clean_prefix text;
  candidate text;
begin
  clean_prefix := upper(regexp_replace(coalesce(base_name, 'PLAYER'), '[^A-Za-z0-9]', '', 'g'));
  clean_prefix := left(case when length(clean_prefix) < 2 then 'RUSH' else clean_prefix end, 6);
  loop
    candidate := clean_prefix || '#' || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.profiles where friend_code = candidate);
  end loop;
  return candidate;
end;
$$;

-- Création automatique du profil lors de la première connexion (Google ou Invité anonyme)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  full_name text;
  avatar text;
begin
  full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Invité'
  );
  avatar := coalesce(
    nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data->>'picture'), '')
  );

  insert into public.profiles (id, display_name, avatar_url, friend_code)
  values (new.id, full_name, avatar, public.generate_friend_code(full_name))
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. FRIENDSHIPS
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')) default 'pending',
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

create unique index if not exists friendships_unique_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- 3. SESSIONS
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  mode text not null check (mode in ('coop', 'competitive_solo', 'competitive_teams')) default 'coop',
  ranking_rule text not null check (ranking_rule in ('points', 'time')) default 'points',
  status text not null check (status in ('waiting', 'active', 'paused', 'completed')) default 'waiting',
  duration_seconds int not null check (duration_seconds >= 0),
  started_at timestamptz,
  paused_at timestamptz,
  ended_at timestamptz,
  elapsed_seconds_before_pause int not null default 0,
  invite_code text unique not null,
  is_template boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.sessions
  add column if not exists ranking_rule text not null default 'points';

do $$
declare
  v_conname text;
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sessions'::regclass
      and conname = 'sessions_ranking_rule_check'
  ) then
    alter table public.sessions
      add constraint sessions_ranking_rule_check
      check (ranking_rule in ('points', 'time'));
  end if;

  for v_conname in
    select conname
    from pg_constraint
    where conrelid = 'public.sessions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%duration_seconds%'
  loop
    execute format('alter table public.sessions drop constraint if exists %I', v_conname);
  end loop;

  alter table public.sessions
    add constraint sessions_duration_seconds_check
    check (duration_seconds >= 0);
end $$;

create index if not exists idx_sessions_host_templates on public.sessions (host_id) where is_template = true;

-- 4. SESSION PARTICIPANTS
create table if not exists public.session_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_name text,
  role text not null check (role in ('host', 'member')) default 'member',
  joined_at timestamptz not null default now(),
  unique (session_id, user_id)
);

create index if not exists idx_session_participants_user on public.session_participants(user_id);
create index if not exists idx_session_participants_session on public.session_participants(session_id);

-- 4b. EXERCISES (Catalogue canonique des exercices sport)
create table if not exists public.exercises (
  id text primary key,
  name text not null,
  default_unit text not null,
  default_type text not null check (default_type in ('counter', 'timer')),
  default_quick_steps jsonb not null default '[5, 10, 20]'::jsonb,
  aliases text[] not null default '{}',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 5. CHALLENGES
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  exercise_id text references public.exercises(id) on delete set null,
  title text not null,
  category text not null check (category in ('sport', 'gaming', 'fun', 'other')) default 'other',
  scope text not null check (scope in ('collective', 'individual')) default 'collective',
  type text not null check (type in ('boolean', 'counter', 'timer', 'photo_periodic')),
  target_value numeric not null check (target_value > 0),
  unit text not null default '',
  quick_steps jsonb not null default '[1, 5, 10, 25]'::jsonb,
  points int not null default 100,
  interval_minutes int,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.challenges
  add column if not exists exercise_id text references public.exercises(id) on delete set null;

create index if not exists idx_challenges_session on public.challenges(session_id);
create index if not exists idx_challenges_exercise on public.challenges(exercise_id);

-- 6. PROGRESS LOGS (Journal temps réel + Undo + Stats horaires)
create table if not exists public.progress_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta_value numeric not null,
  slot_index int,
  note text,
  photo_path text,
  session_elapsed_seconds int,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.progress_logs
  add column if not exists session_elapsed_seconds int;

create index if not exists idx_progress_logs_session on public.progress_logs(session_id, created_at desc);
create index if not exists idx_progress_logs_challenge on public.progress_logs(challenge_id);
create index if not exists idx_progress_logs_user on public.progress_logs(user_id);

-- 7. PROGRESS LOG REACTIONS (Encouragements temps réel sur le Fil Live)
create table if not exists public.progress_log_reactions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  log_id uuid not null references public.progress_logs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '💪', '👏', '🏆', '😂')),
  created_at timestamptz not null default now(),
  unique (log_id, user_id, emoji)
);

create index if not exists idx_progress_log_reactions_session on public.progress_log_reactions(session_id);
create index if not exists idx_progress_log_reactions_log on public.progress_log_reactions(log_id);

-- ============================================================================
-- FONCTIONS HELPER (SECURITY DEFINER pour éviter toute récursion RLS)
-- ============================================================================

create or replace function public.is_session_member(p_session_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.session_participants
    where session_id = p_session_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_session_host(p_session_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.sessions
    where id = p_session_id and host_id = auth.uid()
  );
$$;

-- Vérifie si l'utilisateur courant peut consulter un profil (soi-même, ami pending/accepted, ou session partagée)
create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    auth.uid() is not null
    and (
      p_profile_id = auth.uid()
      or exists (
        select 1
        from public.friendships f
        where (f.requester_id = auth.uid() and f.addressee_id = p_profile_id)
           or (f.requester_id = p_profile_id and f.addressee_id = auth.uid())
      )
      or exists (
        select 1
        from public.sessions s
        where (
          s.host_id = auth.uid()
          or exists (
            select 1
            from public.session_participants sp1
            where sp1.session_id = s.id and sp1.user_id = auth.uid()
          )
        )
        and (
          s.host_id = p_profile_id
          or exists (
            select 1
            from public.session_participants sp2
            where sp2.session_id = s.id and sp2.user_id = p_profile_id
          )
        )
      )
    );
$$;

-- Rejoindre une session via son code court (ex: 9X4B, rétrocompatible avec RUSH-9X4B)
create or replace function public.join_session_by_code(p_invite_code text, p_team_name text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id uuid;
  v_clean_code text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  v_clean_code := regexp_replace(upper(trim(p_invite_code)), '^RUSH[-_ ]*', '');

  select id into v_session_id
  from public.sessions
  where regexp_replace(upper(trim(invite_code)), '^RUSH[-_ ]*', '') = v_clean_code
  limit 1;

  if v_session_id is null then
    raise exception 'Aucune session trouvée avec ce code';
  end if;

  insert into public.session_participants (session_id, user_id, team_name, role)
  values (v_session_id, auth.uid(), p_team_name, 'member')
  on conflict (session_id, user_id) do nothing;

  return v_session_id;
end;
$$;

-- Trouver un profil par son code ami exact
create or replace function public.find_profile_by_friend_code(p_code text)
returns table (id uuid, display_name text, avatar_url text, friend_code text, created_at timestamptz)
language sql
security definer
stable
set search_path = public
as $$
  select p.id, p.display_name, p.avatar_url, p.friend_code, p.created_at
  from public.profiles p
  where upper(p.friend_code) = upper(trim(p_code))
  limit 1;
$$;

-- Clôture automatique idempotente d'une session active atteignant 100 % (autorisée pour tout membre ou l'hôte)
create or replace function public.auto_complete_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.sessions%rowtype;
  v_now timestamptz := now();
  v_running int := 0;
  v_raw int := 0;
  v_elapsed int := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  if not (public.is_session_member(p_session_id) or public.is_session_host(p_session_id)) then
    raise exception 'Accès refusé à cette session';
  end if;

  select * into v_session
  from public.sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Session introuvable';
  end if;

  if v_session.status <> 'active' then
    return jsonb_build_object(
      'session', to_jsonb(v_session),
      'transitioned', false
    );
  end if;

  if v_session.started_at is not null then
    v_running := greatest(0, floor(extract(epoch from (v_now - v_session.started_at)))::int);
  end if;

  v_raw := greatest(0, coalesce(v_session.elapsed_seconds_before_pause, 0) + v_running);
  if v_session.duration_seconds > 0 then
    v_elapsed := least(v_session.duration_seconds, v_raw);
  else
    v_elapsed := v_raw;
  end if;

  update public.sessions
  set
    status = 'completed',
    ended_at = v_now,
    elapsed_seconds_before_pause = v_elapsed,
    started_at = null,
    paused_at = null
  where id = p_session_id
  returning * into v_session;

  return jsonb_build_object(
    'session', to_jsonb(v_session),
    'transitioned', true
  );
end;
$$;

-- Vérifie si l'utilisateur courant est ami accepté avec un autre utilisateur
create or replace function public.are_accepted_friends(p_other_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = auth.uid() and f.addressee_id = p_other_user_id)
        or (f.requester_id = p_other_user_id and f.addressee_id = auth.uid())
      )
  );
$$;

-- Vue profil ami sécurisée : stats agrégées (avec exos canoniques) + profil public + IDs des sessions partagées (sans jamais exposer les sessions privées)
create or replace function public.get_friend_profile_overview(p_friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_viewer_id uuid := auth.uid();
  v_profile record;
  v_friendship_since timestamptz := null;
  v_total_sessions int := 0;
  v_completed_sessions int := 0;
  v_group_sessions_count int := 0;
  v_total_seconds_played numeric := 0;
  v_completion_sum int := 0;
  v_perfect_sessions_count int := 0;
  v_mvp_wins_count int := 0;
  v_total_actions int := 0;
  v_total_photos int := 0;
  v_total_timer_seconds numeric := 0;
  v_total_reps numeric := 0;
  v_totals_by_unit jsonb := '[]'::jsonb;
  v_totals_by_exercise jsonb := '[]'::jsonb;
  v_shared_session_ids jsonb := '[]'::jsonb;
  v_sess record;
  v_part_count int;
  v_challenge_count int;
  v_ratio_sum numeric;
  v_total_inst int;
  v_session_pct int;
  v_mvp_id uuid;
  v_mvp_points numeric;
  v_elapsed numeric;
begin
  if v_viewer_id is null then
    raise exception 'Accès non autorisé';
  end if;

  if p_friend_id <> v_viewer_id and not public.are_accepted_friends(p_friend_id) then
    raise exception 'Accès non autorisé';
  end if;

  select
    p.id,
    p.display_name,
    p.avatar_url,
    p.friend_code,
    coalesce(p.featured_highlights, '[]'::jsonb) as featured_highlights,
    p.created_at
  into v_profile
  from public.profiles p
  where p.id = p_friend_id;

  if not found then
    raise exception 'Profil introuvable';
  end if;

  if p_friend_id <> v_viewer_id then
    select f.created_at
    into v_friendship_since
    from public.friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = v_viewer_id and f.addressee_id = p_friend_id)
        or (f.requester_id = p_friend_id and f.addressee_id = v_viewer_id)
      )
    limit 1;
  end if;

  -- Agrégats par session du joueur (ignore les logs soft-deleted)
  for v_sess in
    select distinct s.*
    from public.sessions s
    where s.host_id = p_friend_id
       or exists (
         select 1 from public.session_participants sp
         where sp.session_id = s.id and sp.user_id = p_friend_id
       )
  loop
    v_total_sessions := v_total_sessions + 1;
    if v_sess.status = 'completed' then
      v_completed_sessions := v_completed_sessions + 1;
    end if;

    select count(*)::int into v_part_count
    from public.session_participants sp
    where sp.session_id = v_sess.id;

    select count(*)::int into v_challenge_count
    from public.challenges c
    where c.session_id = v_sess.id;

    if v_sess.status = 'completed' and v_part_count >= 2 then
      v_group_sessions_count := v_group_sessions_count + 1;
    end if;

    -- Temps écoulé aligné sur getSessionElapsedSeconds
    if v_sess.status = 'waiting' then
      v_elapsed := 0;
    elsif v_sess.status = 'paused' then
      v_elapsed := least(v_sess.duration_seconds, coalesce(v_sess.elapsed_seconds_before_pause, 0));
    elsif v_sess.status = 'completed' then
      if v_sess.started_at is not null and v_sess.ended_at is not null then
        v_elapsed := least(
          v_sess.duration_seconds,
          coalesce(v_sess.elapsed_seconds_before_pause, 0) +
          greatest(0, floor(extract(epoch from (v_sess.ended_at - v_sess.started_at))))
        );
      elsif v_sess.ended_at is not null then
        v_elapsed := least(v_sess.duration_seconds, coalesce(v_sess.elapsed_seconds_before_pause, 0));
      else
        v_elapsed := least(
          v_sess.duration_seconds,
          case
            when coalesce(v_sess.elapsed_seconds_before_pause, 0) > 0 then v_sess.elapsed_seconds_before_pause
            else v_sess.duration_seconds
          end
        );
      end if;
    else
      if v_sess.started_at is not null then
        v_elapsed := least(
          v_sess.duration_seconds,
          coalesce(v_sess.elapsed_seconds_before_pause, 0) +
          greatest(0, floor(extract(epoch from (now() - v_sess.started_at))))
        );
      else
        v_elapsed := least(v_sess.duration_seconds, coalesce(v_sess.elapsed_seconds_before_pause, 0));
      end if;
    end if;
    v_total_seconds_played := v_total_seconds_played + greatest(0, v_elapsed);

    -- Complétion globale de la session (alignée sur computeStandings : photo_periodic exclu)
    if v_sess.mode = 'competitive_solo' then
      with collective_ratios as (
        select
          least(1, greatest(0,
            case
              when c.type = 'boolean' then case when coalesce(sum(l.delta_value), 0) > 0 then 1 else 0 end
              else greatest(0, coalesce(sum(l.delta_value), 0))
            end / nullif(c.target_value, 0)
          )) as ratio
        from public.challenges c
        left join public.progress_logs l
          on l.challenge_id = c.id and l.deleted_at is null
        where c.session_id = v_sess.id
          and c.scope = 'collective'
          and c.type <> 'photo_periodic'
        group by c.id, c.type, c.target_value
      ),
      individual_ratios as (
        select
          least(1, greatest(0,
            case
              when c.type = 'boolean' then case when coalesce(sum(l.delta_value), 0) > 0 then 1 else 0 end
              else greatest(0, coalesce(sum(l.delta_value), 0))
            end / nullif(c.target_value, 0)
          )) as ratio
        from public.session_participants sp
        cross join public.challenges c
        left join public.progress_logs l
          on l.challenge_id = c.id and l.user_id = sp.user_id and l.deleted_at is null
        where sp.session_id = v_sess.id
          and c.session_id = v_sess.id
          and c.scope = 'individual'
          and c.type <> 'photo_periodic'
        group by sp.user_id, c.id, c.type, c.target_value
      ),
      all_ratios as (
        select ratio from collective_ratios
        union all
        select ratio from individual_ratios
      )
      select coalesce(sum(ratio), 0), count(*)::int
      into v_ratio_sum, v_total_inst
      from all_ratios;
    elsif v_sess.mode = 'competitive_teams' then
      with teams as (
        select
          coalesce(nullif(trim(sp.team_name), ''), 'Sans équipe') as team_key,
          count(*)::int as member_count
        from public.session_participants sp
        where sp.session_id = v_sess.id
        group by 1
      ),
      team_ratios as (
        select
          least(1, greatest(0,
            case
              when c.type = 'boolean' then case when coalesce(sum(l.delta_value), 0) > 0 then 1 else 0 end
              else greatest(0, coalesce(sum(l.delta_value), 0))
            end / nullif(
              case
                when c.scope = 'individual' then c.target_value * greatest(1, t.member_count)
                else c.target_value
              end,
              0
            )
          )) as ratio
        from teams t
        cross join public.challenges c
        left join public.session_participants sp
          on sp.session_id = v_sess.id
         and coalesce(nullif(trim(sp.team_name), ''), 'Sans équipe') = t.team_key
        left join public.progress_logs l
          on l.challenge_id = c.id and l.user_id = sp.user_id and l.deleted_at is null
        where c.session_id = v_sess.id
          and c.type <> 'photo_periodic'
        group by t.team_key, t.member_count, c.id, c.scope, c.type, c.target_value
      )
      select coalesce(sum(ratio), 0), count(*)::int
      into v_ratio_sum, v_total_inst
      from team_ratios;
    else
      with pooled_ratios as (
        select
          least(1, greatest(0,
            case
              when c.type = 'boolean' then case when coalesce(sum(l.delta_value), 0) > 0 then 1 else 0 end
              else greatest(0, coalesce(sum(l.delta_value), 0))
            end / nullif(
              case
                when c.scope = 'individual' then c.target_value * greatest(1, v_part_count)
                else c.target_value
              end,
              0
            )
          )) as ratio
        from public.challenges c
        left join public.progress_logs l
          on l.challenge_id = c.id and l.deleted_at is null
        where c.session_id = v_sess.id
          and c.type <> 'photo_periodic'
        group by c.id, c.scope, c.type, c.target_value
      )
      select coalesce(sum(ratio), 0), count(*)::int
      into v_ratio_sum, v_total_inst
      from pooled_ratios;
    end if;

    v_session_pct := case when v_total_inst > 0 then round((v_ratio_sum / v_total_inst) * 100)::int else 0 end;
    v_completion_sum := v_completion_sum + v_session_pct;
    if v_sess.status = 'completed' and v_challenge_count >= 3 and v_session_pct >= 100 and v_total_inst > 0 then
      v_perfect_sessions_count := v_perfect_sessions_count + 1;
    end if;

    -- Détection MVP sur sessions multijoueurs terminées (>= 2 participants ; photo_periodic = 0 pt)
    if v_sess.status = 'completed' and v_part_count >= 2 then
      with indiv_pts as (
        select
          sp.user_id,
          coalesce(sum(round(
            case
              when v_sess.mode = 'competitive_solo' then
                least(1, greatest(0,
                  case
                    when c.type = 'boolean' then case when coalesce(u_sum.val, 0) > 0 then 1 else 0 end
                    else greatest(0, coalesce(u_sum.val, 0))
                  end / nullif(c.target_value, 0)
                ))
              else
                greatest(0,
                  case
                    when c.type = 'boolean' then case when coalesce(u_sum.val, 0) > 0 then 1 else 0 end
                    else greatest(0, coalesce(u_sum.val, 0))
                  end / nullif(c.target_value, 0)
                )
            end * c.points
          )), 0) as pts
        from public.session_participants sp
        left join public.challenges c
          on c.session_id = v_sess.id
         and c.scope = 'individual'
         and c.type <> 'photo_periodic'
        left join lateral (
          select
            coalesce(sum(l.delta_value), 0) as val
          from public.progress_logs l
          where l.challenge_id = c.id and l.user_id = sp.user_id and l.deleted_at is null
        ) u_sum on true
        where sp.session_id = v_sess.id
        group by sp.user_id
      ),
      coll_pts as (
        select
          sp.user_id,
          coalesce(sum(round(
            case
              when v_sess.mode = 'competitive_solo' then
                least(1, greatest(0, coalesce(u_coll.val, 0) / nullif(c.target_value, 0))) * c.points
              when coalesce(t_coll.val, 0) > 0 and coalesce(u_coll.val, 0) > 0 then
                least(1, u_coll.val / greatest(c.target_value, t_coll.val)) * c.points
              else 0
            end
          )), 0) as pts
        from public.session_participants sp
        left join public.challenges c
          on c.session_id = v_sess.id
         and c.scope = 'collective'
         and c.type <> 'photo_periodic'
        left join lateral (
          select coalesce(sum(l.delta_value), 0) as val
          from public.progress_logs l
          where l.challenge_id = c.id and l.user_id = sp.user_id and l.deleted_at is null
        ) u_coll on true
        left join lateral (
          select coalesce(sum(l.delta_value), 0) as val
          from public.progress_logs l
          where l.challenge_id = c.id and l.deleted_at is null
        ) t_coll on true
        where sp.session_id = v_sess.id
        group by sp.user_id
      ),
      combined as (
        select
          sp.user_id,
          coalesce(i.pts, 0) + coalesce(co.pts, 0) as total_pts
        from public.session_participants sp
        left join indiv_pts i on i.user_id = sp.user_id
        left join coll_pts co on co.user_id = sp.user_id
        where sp.session_id = v_sess.id
      )
      select user_id, total_pts
      into v_mvp_id, v_mvp_points
      from combined
      order by total_pts desc, user_id asc
      limit 1;

      if v_mvp_id = p_friend_id and coalesce(v_mvp_points, 0) > 0 then
        v_mvp_wins_count := v_mvp_wins_count + 1;
      end if;
    end if;
  end loop;

  -- Totaux logs actifs du joueur
  select
    count(*)::int,
    count(*) filter (where l.photo_path is not null and l.photo_path <> '')::int,
    coalesce(sum(case when c.type = 'timer' then greatest(0, l.delta_value) else 0 end), 0),
    coalesce(sum(case when c.type = 'counter' then greatest(0, l.delta_value) else 0 end), 0)
  into v_total_actions, v_total_photos, v_total_timer_seconds, v_total_reps
  from public.progress_logs l
  left join public.challenges c on c.id = l.challenge_id
  where l.user_id = p_friend_id
    and l.deleted_at is null;

  -- Top exercices canoniques (compteurs + chronos, dédoublonnés via public.exercises + alias)
  with resolved_logs as (
    select
      c.type as kind,
      greatest(0, l.delta_value) as val,
      ex.id as exercise_id,
      coalesce(
        case
          when ex.id is not null and c.type = ex.default_type then ex.id
          when ex.id is not null then ex.id || ':' || c.type
          else 'custom:' || c.type || ':' || lower(trim(
            case
              when c.type = 'timer' then coalesce(nullif(trim(c.title), ''), 'chrono')
              else coalesce(nullif(trim(c.unit), ''), nullif(trim(c.title), ''), 'autre')
            end
          ))
        end,
        'custom:' || c.type
      ) as ex_key,
      coalesce(
        ex.name,
        nullif(trim(case when c.type = 'timer' then c.title else coalesce(nullif(c.unit, ''), c.title) end), ''),
        case when c.type = 'timer' then 'Chrono' else 'Répétitions' end
      ) as ex_label,
      case
        when c.type = 'timer' then 's'
        else coalesce(ex.default_unit, nullif(trim(c.unit), ''), 'reps')
      end as ex_unit
    from public.progress_logs l
    join public.challenges c on c.id = l.challenge_id
    left join lateral (
      select e.id, e.name, e.default_unit, e.default_type
      from public.exercises e
      where e.id = c.exercise_id
         or (
           c.exercise_id is null
           and c.category not in ('gaming', 'fun')
           and (
             lower(trim(coalesce(c.unit, ''))) = any(e.aliases)
             or lower(trim(coalesce(c.title, ''))) = any(e.aliases)
           )
         )
      order by (e.id = c.exercise_id) desc nulls last, e.sort_order asc
      limit 1
    ) ex on true
    where l.user_id = p_friend_id
      and l.deleted_at is null
      and c.type in ('counter', 'timer')
  ),
  grouped_exercises as (
    select
      ex_key,
      max(exercise_id) as exercise_id,
      min(ex_label) as ex_label,
      kind,
      min(ex_unit) as ex_unit,
      sum(val) as ex_total
    from resolved_logs
    group by ex_key, kind
    having sum(val) > 0
  )
  select
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'key', g.ex_key,
            'exercise_id', g.exercise_id,
            'label', g.ex_label,
            'kind', g.kind,
            'unit', g.ex_unit,
            'total', round(g.ex_total)::int
          )
          order by (g.kind = 'counter') desc, g.ex_total desc, g.ex_label asc
        )
        from (select * from grouped_exercises order by (kind = 'counter') desc, ex_total desc, ex_label asc limit 12) g
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('unit', g.ex_label, 'total', round(g.ex_total)::int)
          order by g.ex_total desc, g.ex_label asc
        )
        from (select * from grouped_exercises where kind = 'counter' order by ex_total desc, ex_label asc limit 10) g
      ),
      '[]'::jsonb
    )
  into v_totals_by_exercise, v_totals_by_unit;

  -- IDs des sessions partagées uniquement (auth.uid() membre/hôte ET p_friend_id membre/hôte)
  if p_friend_id <> v_viewer_id then
    select coalesce(jsonb_agg(shared.id order by shared.created_at desc), '[]'::jsonb)
    into v_shared_session_ids
    from (
      select distinct s.id, s.created_at
      from public.sessions s
      where (
        s.host_id = v_viewer_id
        or exists (
          select 1 from public.session_participants sp1
          where sp1.session_id = s.id and sp1.user_id = v_viewer_id
        )
      )
      and (
        s.host_id = p_friend_id
        or exists (
          select 1 from public.session_participants sp2
          where sp2.session_id = s.id and sp2.user_id = p_friend_id
        )
      )
    ) shared;
  end if;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'id', v_profile.id,
      'display_name', v_profile.display_name,
      'avatar_url', v_profile.avatar_url,
      'friend_code', v_profile.friend_code,
      'featured_highlights', v_profile.featured_highlights,
      'created_at', v_profile.created_at
    ),
    'friendship_since', v_friendship_since,
    'stats', jsonb_build_object(
      'total_sessions', v_total_sessions,
      'completed_sessions', v_completed_sessions,
      'group_sessions_count', v_group_sessions_count,
      'total_hours_played', round((v_total_seconds_played / 3600.0)::numeric, 1),
      'avg_completion_pct', case when v_total_sessions > 0 then round(v_completion_sum::numeric / v_total_sessions)::int else 0 end,
      'total_actions', v_total_actions,
      'total_reps', round(v_total_reps)::int,
      'total_photos', v_total_photos,
      'total_timer_seconds', round(v_total_timer_seconds)::int,
      'perfect_sessions_count', v_perfect_sessions_count,
      'mvp_wins_count', v_mvp_wins_count,
      'totals_by_unit', v_totals_by_unit,
      'totals_by_exercise', v_totals_by_exercise
    ),
    'shared_session_ids', v_shared_session_ids
  );
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.sessions enable row level security;
alter table public.session_participants enable row level security;
alter table public.challenges enable row level security;
alter table public.progress_logs enable row level security;
alter table public.progress_log_reactions enable row level security;

-- PROFILES : lecture restreinte au propriétaire, aux amis (pending/accepted) et aux co-participants d'une session ; recherche par code via RPC find_profile_by_friend_code
drop policy if exists "profiles_select_auth" on public.profiles;
create policy "profiles_select_auth" on public.profiles
  for select to authenticated
  using (public.can_view_profile(id));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- FRIENDSHIPS
drop policy if exists "friendships_select_own" on public.friendships;
create policy "friendships_select_own" on public.friendships
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own" on public.friendships
  for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');

drop policy if exists "friendships_update_addressee" on public.friendships;
create policy "friendships_update_addressee" on public.friendships
  for update to authenticated
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid() and status = 'accepted');

drop policy if exists "friendships_delete_own" on public.friendships;
create policy "friendships_delete_own" on public.friendships
  for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- SESSIONS
drop policy if exists "sessions_select_member" on public.sessions;
create policy "sessions_select_member" on public.sessions
  for select to authenticated
  using (host_id = auth.uid() or public.is_session_member(id));

drop policy if exists "sessions_insert_host" on public.sessions;
create policy "sessions_insert_host" on public.sessions
  for insert to authenticated
  with check (host_id = auth.uid());

drop policy if exists "sessions_update_host" on public.sessions;
create policy "sessions_update_host" on public.sessions
  for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());

drop policy if exists "sessions_delete_host" on public.sessions;
create policy "sessions_delete_host" on public.sessions
  for delete to authenticated
  using (host_id = auth.uid());

-- SESSION PARTICIPANTS
drop policy if exists "participants_select_member" on public.session_participants;
create policy "participants_select_member" on public.session_participants
  for select to authenticated
  using (public.is_session_member(session_id) or public.is_session_host(session_id));

-- Seul l'hôte peut insérer directement des participants (les membres rejoignent via la RPC join_session_by_code)
drop policy if exists "participants_insert_host_or_self" on public.session_participants;
drop policy if exists "participants_insert_host" on public.session_participants;
create policy "participants_insert_host" on public.session_participants
  for insert to authenticated
  with check (public.is_session_host(session_id));

drop policy if exists "participants_update_host_or_self" on public.session_participants;
create policy "participants_update_host_or_self" on public.session_participants
  for update to authenticated
  using (public.is_session_host(session_id) or user_id = auth.uid())
  with check (public.is_session_host(session_id) or user_id = auth.uid());

drop policy if exists "participants_delete_host_or_self" on public.session_participants;
create policy "participants_delete_host_or_self" on public.session_participants
  for delete to authenticated
  using (public.is_session_host(session_id) or user_id = auth.uid());

-- CHALLENGES
drop policy if exists "challenges_select_member" on public.challenges;
create policy "challenges_select_member" on public.challenges
  for select to authenticated
  using (public.is_session_member(session_id) or public.is_session_host(session_id));

drop policy if exists "challenges_manage_host" on public.challenges;
create policy "challenges_manage_host" on public.challenges
  for all to authenticated
  using (public.is_session_host(session_id))
  with check (public.is_session_host(session_id));

-- PROGRESS LOGS
drop policy if exists "logs_select_member" on public.progress_logs;
create policy "logs_select_member" on public.progress_logs
  for select to authenticated
  using (public.is_session_member(session_id) or public.is_session_host(session_id));

drop policy if exists "logs_insert_member" on public.progress_logs;
create policy "logs_insert_member" on public.progress_logs
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (public.is_session_member(session_id) or public.is_session_host(session_id))
    and exists (
      select 1 from public.sessions s
      where s.id = session_id and s.status in ('active', 'paused')
    )
  );

drop policy if exists "logs_update_owner_or_host" on public.progress_logs;
create policy "logs_update_owner_or_host" on public.progress_logs
  for update to authenticated
  using (user_id = auth.uid() or public.is_session_host(session_id))
  with check (user_id = auth.uid() or public.is_session_host(session_id));

-- PROGRESS LOG REACTIONS
drop policy if exists "reactions_select_member" on public.progress_log_reactions;
create policy "reactions_select_member" on public.progress_log_reactions
  for select to authenticated
  using (public.is_session_member(session_id) or public.is_session_host(session_id));

drop policy if exists "reactions_insert_member" on public.progress_log_reactions;
create policy "reactions_insert_member" on public.progress_log_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (public.is_session_member(session_id) or public.is_session_host(session_id))
  );

drop policy if exists "reactions_delete_owner_or_host" on public.progress_log_reactions;
create policy "reactions_delete_owner_or_host" on public.progress_log_reactions
  for delete to authenticated
  using (user_id = auth.uid() or public.is_session_host(session_id));

-- ============================================================================
-- TRIGGERS DE GARDE D'IMMUABILITÉ (Complément RLS sur UPDATE)
-- ============================================================================

-- Friendships : empêche toute modification de requester_id, addressee_id, created_at ou id
create or replace function public.guard_friendships_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.requester_id is distinct from old.requester_id
     or new.addressee_id is distinct from old.addressee_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Modification non autorisée des champs immuables de friendships';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_friendships_update on public.friendships;
create trigger trg_guard_friendships_update
  before update on public.friendships
  for each row execute function public.guard_friendships_update();

-- Session participants : interdit le changement d'identité/session et empêche un non-hôte d'escalader role (seul team_name est modifiable par un membre)
create or replace function public.guard_session_participants_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.session_id is distinct from old.session_id
     or new.user_id is distinct from old.user_id
     or new.joined_at is distinct from old.joined_at then
    raise exception 'Modification non autorisée des champs immuables de session_participants';
  end if;

  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_session_host(old.session_id) then
    raise exception 'Seul l''hôte de la session peut modifier le rôle d''un participant';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_session_participants_update on public.session_participants;
create trigger trg_guard_session_participants_update
  before update on public.session_participants
  for each row execute function public.guard_session_participants_update();

-- Progress logs : horodatage serveur du temps écoulé de session lors de l'insertion
create or replace function public.set_progress_log_elapsed_seconds()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.sessions%rowtype;
  v_raw int := 0;
  v_running int := 0;
begin
  if new.session_elapsed_seconds is not null then
    new.session_elapsed_seconds := greatest(0, new.session_elapsed_seconds);
    return new;
  end if;

  select * into v_session
  from public.sessions
  where id = new.session_id;

  if not found or v_session.status = 'waiting' then
    new.session_elapsed_seconds := 0;
    return new;
  end if;

  if v_session.status = 'paused' then
    v_raw := greatest(0, coalesce(v_session.elapsed_seconds_before_pause, 0));
  elsif v_session.status = 'completed' then
    if v_session.started_at is not null and v_session.ended_at is not null then
      v_running := greatest(0, floor(extract(epoch from (v_session.ended_at - v_session.started_at)))::int);
      v_raw := greatest(0, coalesce(v_session.elapsed_seconds_before_pause, 0) + v_running);
    else
      v_raw := greatest(0, coalesce(v_session.elapsed_seconds_before_pause, 0));
    end if;
  else
    if v_session.started_at is not null then
      v_running := greatest(0, floor(extract(epoch from (coalesce(new.created_at, now()) - v_session.started_at)))::int);
    end if;
    v_raw := greatest(0, coalesce(v_session.elapsed_seconds_before_pause, 0) + v_running);
  end if;

  if v_session.duration_seconds > 0 then
    new.session_elapsed_seconds := least(v_session.duration_seconds, v_raw);
  else
    new.session_elapsed_seconds := v_raw;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_progress_logs_set_elapsed on public.progress_logs;
create trigger trg_progress_logs_set_elapsed
  before insert on public.progress_logs
  for each row execute function public.set_progress_log_elapsed_seconds();

-- Progress logs : seul deleted_at (soft-delete) peut être modifié après insertion
create or replace function public.guard_progress_logs_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.session_id is distinct from old.session_id
     or new.challenge_id is distinct from old.challenge_id
     or new.user_id is distinct from old.user_id
     or new.delta_value is distinct from old.delta_value
     or new.slot_index is distinct from old.slot_index
     or new.note is distinct from old.note
     or new.photo_path is distinct from old.photo_path
     or new.session_elapsed_seconds is distinct from old.session_elapsed_seconds
     or new.created_at is distinct from old.created_at then
    raise exception 'Seul le champ deleted_at peut être modifié sur progress_logs';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_progress_logs_update on public.progress_logs;
create trigger trg_guard_progress_logs_update
  before update on public.progress_logs
  for each row execute function public.guard_progress_logs_update();

-- ============================================================================
-- DROITS SQL EXPLICITES POUR LE RÔLE AUTHENTICATED (sécurisés par RLS)
-- ============================================================================
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.friendships,
  public.sessions,
  public.session_participants,
  public.challenges,
  public.progress_logs,
  public.progress_log_reactions
to authenticated;

grant execute on function public.is_session_member(uuid) to authenticated;
grant execute on function public.is_session_host(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.join_session_by_code(text, text) to authenticated;
grant execute on function public.find_profile_by_friend_code(text) to authenticated;
grant execute on function public.auto_complete_session(uuid) to authenticated;
grant execute on function public.are_accepted_friends(uuid) to authenticated;
grant execute on function public.get_friend_profile_overview(uuid) to authenticated;

-- ============================================================================
-- REALTIME (Synchronisation instantanée)
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.sessions;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.session_participants;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.challenges;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.progress_logs;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.progress_log_reactions;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- STORAGE BUCKET POUR LES PHOTOS (Compression WebP côté client)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'challenge-photos',
  'challenge-photos',
  false,
  2097152, -- 2 Mo max par fichier (les WebP compressées pèsent ~100 Ko)
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists "photos_select_session_members" on storage.objects;
create policy "photos_select_session_members" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'challenge-photos'
    and public.is_session_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "photos_insert_session_members" on storage.objects;
create policy "photos_insert_session_members" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'challenge-photos'
    and public.is_session_member(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "photos_delete_owner" on storage.objects;
create policy "photos_delete_owner" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'challenge-photos'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- ============================================================================
-- STORAGE BUCKET POUR LES AVATARS PROFIL (Public en lecture, max 1 Mo)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  1048576, -- 1 Mo max par avatar
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_select_public" on storage.objects;
create policy "avatars_select_public" on storage.objects
  for select to public
  using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_owner" on storage.objects;
create policy "avatars_insert_owner" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_owner" on storage.objects;
create policy "avatars_update_owner" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_owner" on storage.objects;
create policy "avatars_delete_owner" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- CATALOGUE CANONIQUE D'EXERCICES SPORT (RLS, DROITS & PRÉ-REMPLISSAGE)
-- ============================================================================
alter table public.exercises enable row level security;

drop policy if exists "exercises_select_auth" on public.exercises;
create policy "exercises_select_auth" on public.exercises
  for select to authenticated
  using (true);

grant select on table public.exercises to authenticated;

insert into public.exercises (id, name, default_unit, default_type, default_quick_steps, aliases, sort_order)
values
  -- 1..15 : Classiques historiques (IDs conservés pour rétrocompatibilité)
  ('pushups', 'Pompes', 'pompes', 'counter', '[5, 10, 20, 50]'::jsonb, array['push up'], 1),
  ('squats', 'Squats', 'squats', 'counter', '[10, 20, 25, 50]'::jsonb, array['air squat', 'flexion'], 2),
  ('pullups', 'Tractions', 'tractions', 'counter', '[1, 2, 5, 10]'::jsonb, array['pull up', 'chin up'], 3),
  ('plank', 'Gainage', 'min', 'timer', '[30, 60, 120]'::jsonb, array['planche', 'plank'], 4),
  ('wall_sit', 'Chaise', 'min', 'timer', '[30, 60, 120]'::jsonb, array['wall sit', 'chaise murale'], 5),
  ('crunches', 'Abdos', 'abdos', 'counter', '[10, 20, 30, 50]'::jsonb, array['crunch', 'abdominaux', 'abs'], 6),
  ('burpees', 'Burpees', 'burpees', 'counter', '[5, 10, 15, 20]'::jsonb, array['burpie'], 7),
  ('lunges', 'Fentes', 'fentes', 'counter', '[10, 20, 40]'::jsonb, array['lunge'], 8),
  ('dips', 'Dips', 'dips', 'counter', '[5, 10, 15, 25]'::jsonb, array['dips triceps'], 9),
  ('jumping_jacks', 'Jumping Jacks', 'sauts', 'counter', '[20, 50, 100]'::jsonb, array['saut en étoile'], 10),
  ('jump_rope', 'Corde à sauter', 'sauts', 'counter', '[25, 50, 100, 200]'::jsonb, array['jump rope', 'skipping', 'saut à la corde', 'double under'], 11),
  ('sit_ups', 'Sit-ups', 'sit-ups', 'counter', '[10, 20, 30, 50]'::jsonb, array['relevé de buste'], 12),
  ('mountain_climbers', 'Mountain Climbers', 'reps', 'counter', '[10, 20, 40, 50]'::jsonb, array['grimpeur'], 13),
  ('high_knees', 'Montées de genoux', 'montées', 'counter', '[20, 40, 60, 100]'::jsonb, array['high knee', 'genoux hauts'], 14),
  ('running', 'Course à pied', 'km', 'counter', '[1, 2, 3, 5]'::jsonb, array['course', 'footing', 'jogging', 'running', 'run'], 15),

  -- 16..23 : Poids du corps & Haut du corps
  ('diamond_pushups', 'Pompes diamant', 'pompes', 'counter', '[5, 10, 15, 25]'::jsonb, array['diamond push up', 'pompes serrées'], 16),
  ('incline_pushups', 'Pompes inclinées', 'pompes', 'counter', '[5, 10, 20, 30]'::jsonb, array['incline push up'], 17),
  ('decline_pushups', 'Pompes déclinées', 'pompes', 'counter', '[5, 10, 15, 25]'::jsonb, array['decline push up'], 18),
  ('pike_pushups', 'Pompes pike', 'pompes', 'counter', '[5, 10, 15, 20]'::jsonb, array['pike push up', 'pompes épaules'], 19),
  ('australian_pullups', 'Tractions australiennes', 'reps', 'counter', '[5, 10, 15, 25]'::jsonb, array['rowing inversé', 'inverted row'], 20),
  ('muscle_ups', 'Muscle-ups', 'muscle-ups', 'counter', '[1, 2, 5, 10]'::jsonb, array['bar muscle up'], 21),
  ('handstand_hold', 'Équilibre sur les mains', 'min', 'timer', '[15, 30, 60]'::jsonb, array['handstand', 'poirier'], 22),
  ('dead_hang', 'Suspension barre fixe', 'min', 'timer', '[15, 30, 60]'::jsonb, array['dead hang', 'suspension'], 23),

  -- 24..31 : Abdos & Gainage
  ('side_plank', 'Gainage latéral', 'min', 'timer', '[30, 60, 90]'::jsonb, array['side plank', 'planche latérale'], 24),
  ('hollow_hold', 'Hollow hold', 'min', 'timer', '[20, 30, 60]'::jsonb, array['gainage creux', 'banane'], 25),
  ('superman_hold', 'Superman', 'min', 'timer', '[20, 30, 60]'::jsonb, array['gainage dorsal', 'extension lombaire'], 26),
  ('leg_raises', 'Relevés de jambes', 'reps', 'counter', '[10, 15, 25, 40]'::jsonb, array['leg raise', 'toes to bar'], 27),
  ('russian_twists', 'Russian twists', 'reps', 'counter', '[10, 20, 40, 60]'::jsonb, array['rotation russe', 'abdos obliques'], 28),
  ('bicycle_crunches', 'Abdos vélo', 'reps', 'counter', '[10, 20, 40, 60]'::jsonb, array['bicycle crunch', 'crunch vélo'], 29),
  ('flutter_kicks', 'Battements de jambes', 'reps', 'counter', '[20, 40, 60, 100]'::jsonb, array['flutter kick', 'ciseaux abdos'], 30),
  ('v_ups', 'V-ups', 'reps', 'counter', '[5, 10, 15, 25]'::jsonb, array['jackknife', 'abdos en V'], 31),

  -- 32..40 : Jambes & Fessiers
  ('jump_squats', 'Squats sautés', 'squats', 'counter', '[5, 10, 15, 25]'::jsonb, array['jump squat', 'squat jump'], 32),
  ('bulgarian_split_squats', 'Squats bulgares', 'reps', 'counter', '[6, 10, 15, 20]'::jsonb, array['bulgarian split squat', 'fentes bulgares'], 33),
  ('sumo_squats', 'Squats sumo', 'squats', 'counter', '[10, 15, 25, 40]'::jsonb, array['sumo squat'], 34),
  ('pistol_squats', 'Pistol squats', 'reps', 'counter', '[2, 5, 10, 15]'::jsonb, array['squat une jambe'], 35),
  ('glute_bridges', 'Pont fessier', 'reps', 'counter', '[10, 20, 30, 50]'::jsonb, array['glute bridge', 'relevé de bassin'], 36),
  ('hip_thrusts', 'Hip thrust', 'reps', 'counter', '[8, 12, 20, 30]'::jsonb, array['relevé de hanches'], 37),
  ('calf_raises', 'Extensions mollets', 'reps', 'counter', '[15, 25, 40, 60]'::jsonb, array['calf raise'], 38),
  ('step_ups', 'Step-ups', 'reps', 'counter', '[10, 20, 30, 50]'::jsonb, array['montées sur banc'], 39),
  ('box_jumps', 'Box jumps', 'sauts', 'counter', '[5, 10, 15, 25]'::jsonb, array['saut sur boîte'], 40),

  -- 41..49 : Musculation
  ('bench_press', 'Développé couché', 'reps', 'counter', '[5, 8, 12, 20]'::jsonb, array['bench press', 'bench'], 41),
  ('overhead_press', 'Développé militaire', 'reps', 'counter', '[5, 8, 12, 20]'::jsonb, array['overhead press', 'développé épaules'], 42),
  ('deadlift', 'Soulevé de terre', 'reps', 'counter', '[3, 5, 8, 12]'::jsonb, array['deadlift', 'sdt'], 43),
  ('barbell_row', 'Rowing dos', 'reps', 'counter', '[6, 10, 15, 20]'::jsonb, array['rowing barre', 'rowing haltères', 'tirage horizontal'], 44),
  ('bicep_curls', 'Curl biceps', 'reps', 'counter', '[8, 12, 20, 30]'::jsonb, array['bicep curl', 'flexion biceps'], 45),
  ('tricep_extensions', 'Extensions triceps', 'reps', 'counter', '[8, 12, 20, 30]'::jsonb, array['barre au front', 'skull crusher'], 46),
  ('lateral_raises', 'Élévations latérales', 'reps', 'counter', '[10, 15, 20, 30]'::jsonb, array['lateral raise'], 47),
  ('kettlebell_swings', 'Kettlebell swings', 'reps', 'counter', '[10, 15, 25, 40]'::jsonb, array['kb swing'], 48),
  ('thrusters', 'Thrusters', 'reps', 'counter', '[5, 10, 15, 20]'::jsonb, array['squat développé'], 49),

  -- 50..55 : Cardio & Endurance
  ('rowing_machine', 'Rameur', 'm', 'counter', '[250, 500, 1000, 2000]'::jsonb, array['ergo', 'concept2', 'aviron indoor'], 50),
  ('cycling', 'Vélo', 'km', 'counter', '[2, 5, 10, 20]'::jsonb, array['cyclisme', 'spinning', 'bike'], 51),
  ('swimming', 'Natation', 'm', 'counter', '[100, 250, 500, 1000]'::jsonb, array['nage', 'piscine', 'crawl'], 52),
  ('stair_climbing', 'Montées d’escaliers', 'étages', 'counter', '[5, 10, 20, 50]'::jsonb, array['escaliers', 'stepper'], 53),
  ('butt_kicks', 'Talons-fesses', 'reps', 'counter', '[20, 40, 60, 100]'::jsonb, array['butt kick'], 54),
  ('sprints', 'Sprints', 'sprints', 'counter', '[2, 5, 10, 20]'::jsonb, array['fractionné'], 55)
on conflict (id) do update set
  name = excluded.name,
  default_unit = excluded.default_unit,
  default_type = excluded.default_type,
  default_quick_steps = excluded.default_quick_steps,
  aliases = excluded.aliases,
  sort_order = excluded.sort_order;



-- ============================================================================
-- RushDéfis — Migration 20270101000003 : Saisons & Ligues entre Amis
-- Idempotente : peut être exécutée plusieurs fois sans risque sur une base
-- déjà initialisée avec schema.sql ou les migrations précédentes.
-- ============================================================================

-- Classement agrégé de la ligue (utilisateur courant + amis acceptés) sur la période demandée
-- ('month' = mois civil courant UTC basé sur started_at || created_at, 'all_time' = toutes).
-- SECURITY DEFINER : agrège uniquement des compteurs globaux sans jamais exposer
-- les détails des sessions privées non partagées.
create or replace function public.get_friends_league(p_period text default 'month')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_viewer_id uuid := auth.uid();
  v_period text := case
    when lower(trim(coalesce(p_period, 'month'))) = 'all_time' then 'all_time'
    else 'month'
  end;
  v_month_start timestamp := date_trunc('month', now() at time zone 'UTC');
  v_current_week date := date_trunc('week', now() at time zone 'UTC')::date;
  v_prev_week date := (date_trunc('week', now() at time zone 'UTC')::date - 7);
  v_members jsonb := '[]'::jsonb;
  v_member record;
  v_sess record;
  v_total_sessions int;
  v_completed_sessions int;
  v_total_seconds_played numeric;
  v_total_reps numeric;
  v_total_actions int;
  v_active_week_streak int;
  v_mvp_wins_count int;
  v_top_exercise_label text;
  v_part_count int;
  v_elapsed numeric;
  v_mvp_id uuid;
  v_mvp_points numeric;
begin
  if v_viewer_id is null then
    raise exception 'Accès non autorisé';
  end if;

  for v_member in
    select
      p.id,
      p.display_name,
      p.avatar_url,
      p.friend_code,
      coalesce(p.featured_highlights, '[]'::jsonb) as featured_highlights,
      p.created_at
    from public.profiles p
    where p.id in (
      select v_viewer_id
      union
      select case
        when f.requester_id = v_viewer_id then f.addressee_id
        else f.requester_id
      end
      from public.friendships f
      where f.status = 'accepted'
        and (f.requester_id = v_viewer_id or f.addressee_id = v_viewer_id)
    )
      and (p.id = v_viewer_id or public.are_accepted_friends(p.id))
    order by (p.id = v_viewer_id) desc, p.display_name asc, p.id asc
  loop
    v_total_sessions := 0;
    v_completed_sessions := 0;
    v_total_seconds_played := 0;
    v_total_reps := 0;
    v_total_actions := 0;
    v_active_week_streak := 0;
    v_mvp_wins_count := 0;
    v_top_exercise_label := null;

    -- Série hebdomadaire active (semaines ISO lun-dim consécutives ancrées sur semaine courante ou précédente)
    -- Calculée sur l'ensemble des sessions du membre pour préserver la continuité à cheval sur deux mois.
    with member_weeks as (
      select distinct
        date_trunc('week', coalesce(s.started_at, s.created_at) at time zone 'UTC')::date as week_start
      from public.sessions s
      where s.host_id = v_member.id
         or exists (
           select 1
           from public.session_participants sp
           where sp.session_id = s.id and sp.user_id = v_member.id
         )
    ),
    anchor as (
      select case
        when exists (select 1 from member_weeks where week_start = v_current_week) then v_current_week
        when exists (select 1 from member_weeks where week_start = v_prev_week) then v_prev_week
        else null
      end as start_week
    ),
    numbered as (
      select
        mw.week_start,
        a.start_week,
        row_number() over (order by mw.week_start desc) - 1 as rn
      from member_weeks mw
      cross join anchor a
      where a.start_week is not null
        and mw.week_start <= a.start_week
    )
    select coalesce(count(*)::int, 0)
    into v_active_week_streak
    from numbered
    where week_start = start_week - (rn::int * 7);

    -- Agrégats sur les sessions de la période demandée
    for v_sess in
      select distinct s.*
      from public.sessions s
      where (
        s.host_id = v_member.id
        or exists (
          select 1
          from public.session_participants sp
          where sp.session_id = s.id and sp.user_id = v_member.id
        )
      )
        and (
          v_period = 'all_time'
          or date_trunc('month', coalesce(s.started_at, s.created_at) at time zone 'UTC') = v_month_start
        )
    loop
      v_total_sessions := v_total_sessions + 1;
      if v_sess.status = 'completed' then
        v_completed_sessions := v_completed_sessions + 1;
      end if;

      -- Temps écoulé aligné sur getSessionElapsedSeconds
      if v_sess.status = 'waiting' then
        v_elapsed := 0;
      elsif v_sess.status = 'paused' then
        v_elapsed := least(v_sess.duration_seconds, coalesce(v_sess.elapsed_seconds_before_pause, 0));
      elsif v_sess.status = 'completed' then
        if v_sess.started_at is not null and v_sess.ended_at is not null then
          v_elapsed := least(
            v_sess.duration_seconds,
            coalesce(v_sess.elapsed_seconds_before_pause, 0) +
            greatest(0, floor(extract(epoch from (v_sess.ended_at - v_sess.started_at))))
          );
        elsif v_sess.ended_at is not null then
          v_elapsed := least(v_sess.duration_seconds, coalesce(v_sess.elapsed_seconds_before_pause, 0));
        else
          v_elapsed := least(
            v_sess.duration_seconds,
            case
              when coalesce(v_sess.elapsed_seconds_before_pause, 0) > 0 then v_sess.elapsed_seconds_before_pause
              else v_sess.duration_seconds
            end
          );
        end if;
      else
        if v_sess.started_at is not null then
          v_elapsed := least(
            v_sess.duration_seconds,
            coalesce(v_sess.elapsed_seconds_before_pause, 0) +
            greatest(0, floor(extract(epoch from (now() - v_sess.started_at))))
          );
        else
          v_elapsed := least(v_sess.duration_seconds, coalesce(v_sess.elapsed_seconds_before_pause, 0));
        end if;
      end if;
      v_total_seconds_played := v_total_seconds_played + greatest(0, v_elapsed);

      -- Détection MVP sur sessions multijoueurs terminées (>= 2 participants ; logs soft-deleted ignorés)
      if v_sess.status = 'completed' then
        select count(*)::int into v_part_count
        from public.session_participants sp
        where sp.session_id = v_sess.id;

        if v_part_count >= 2 then
          with indiv_pts as (
            select
              sp.user_id,
              coalesce(sum(round(
                case
                  when v_sess.mode = 'competitive_solo' then
                    least(1, greatest(0,
                      case
                        when c.type = 'boolean' then case when coalesce(u_sum.val, 0) > 0 then 1 else 0 end
                        else greatest(0, coalesce(u_sum.val, 0))
                      end / nullif(c.target_value, 0)
                    ))
                  else
                    greatest(0,
                      case
                        when c.type = 'boolean' then case when coalesce(u_sum.val, 0) > 0 then 1 else 0 end
                        else greatest(0, coalesce(u_sum.val, 0))
                      end / nullif(c.target_value, 0)
                    )
                end * c.points
              )), 0) as pts
            from public.session_participants sp
            left join public.challenges c
              on c.session_id = v_sess.id
             and c.scope = 'individual'
             and c.type <> 'photo_periodic'
            left join lateral (
              select coalesce(sum(l.delta_value), 0) as val
              from public.progress_logs l
              where l.challenge_id = c.id
                and l.user_id = sp.user_id
                and l.deleted_at is null
            ) u_sum on true
            where sp.session_id = v_sess.id
            group by sp.user_id
          ),
          coll_pts as (
            select
              sp.user_id,
              coalesce(sum(round(
                case
                  when v_sess.mode = 'competitive_solo' then
                    least(1, greatest(0, coalesce(u_coll.val, 0) / nullif(c.target_value, 0))) * c.points
                  when coalesce(t_coll.val, 0) > 0 and coalesce(u_coll.val, 0) > 0 then
                    least(1, u_coll.val / greatest(c.target_value, t_coll.val)) * c.points
                  else 0
                end
              )), 0) as pts
            from public.session_participants sp
            left join public.challenges c
              on c.session_id = v_sess.id
             and c.scope = 'collective'
             and c.type <> 'photo_periodic'
            left join lateral (
              select coalesce(sum(l.delta_value), 0) as val
              from public.progress_logs l
              where l.challenge_id = c.id
                and l.user_id = sp.user_id
                and l.deleted_at is null
            ) u_coll on true
            left join lateral (
              select coalesce(sum(l.delta_value), 0) as val
              from public.progress_logs l
              where l.challenge_id = c.id
                and l.deleted_at is null
            ) t_coll on true
            where sp.session_id = v_sess.id
            group by sp.user_id
          ),
          combined as (
            select
              sp.user_id,
              coalesce(i.pts, 0) + coalesce(co.pts, 0) as total_pts
            from public.session_participants sp
            left join indiv_pts i on i.user_id = sp.user_id
            left join coll_pts co on co.user_id = sp.user_id
            where sp.session_id = v_sess.id
          )
          select user_id, total_pts
          into v_mvp_id, v_mvp_points
          from combined
          order by total_pts desc, user_id asc
          limit 1;

          if v_mvp_id = v_member.id and coalesce(v_mvp_points, 0) > 0 then
            v_mvp_wins_count := v_mvp_wins_count + 1;
          end if;
        end if;
      end if;
    end loop;

    -- Totaux des logs actifs sur les sessions de la période (deleted_at is null)
    select
      count(*)::int,
      coalesce(sum(case when c.type = 'counter' then greatest(0, l.delta_value) else 0 end), 0)
    into v_total_actions, v_total_reps
    from public.progress_logs l
    join public.sessions s on s.id = l.session_id
    left join public.challenges c on c.id = l.challenge_id
    where l.user_id = v_member.id
      and l.deleted_at is null
      and (
        s.host_id = v_member.id
        or exists (
          select 1
          from public.session_participants sp
          where sp.session_id = s.id and sp.user_id = v_member.id
        )
      )
      and (
        v_period = 'all_time'
        or date_trunc('month', coalesce(s.started_at, s.created_at) at time zone 'UTC') = v_month_start
      );

    -- Exercice le plus pratiqué sur la période (dédoublonnage canonique identique à get_friend_profile_overview)
    with resolved_logs as (
      select
        c.type as kind,
        l.session_id,
        greatest(0, l.delta_value) as val,
        coalesce(
          case
            when ex.id is not null and c.type = ex.default_type then ex.id
            when ex.id is not null then ex.id || ':' || c.type
            else 'custom:' || c.type || ':' || lower(trim(
              case
                when c.type = 'timer' then coalesce(nullif(trim(c.title), ''), 'chrono')
                else coalesce(nullif(trim(c.unit), ''), nullif(trim(c.title), ''), 'autre')
              end
            ))
          end,
          'custom:' || c.type
        ) as ex_key,
        coalesce(
          ex.name,
          nullif(trim(case when c.type = 'timer' then c.title else coalesce(nullif(c.unit, ''), c.title) end), ''),
          case when c.type = 'timer' then 'Chrono' else 'Répétitions' end
        ) as ex_label
      from public.progress_logs l
      join public.sessions s on s.id = l.session_id
      join public.challenges c on c.id = l.challenge_id
      left join lateral (
        select e.id, e.name, e.default_unit, e.default_type
        from public.exercises e
        where e.id = c.exercise_id
           or (
             c.exercise_id is null
             and c.category not in ('gaming', 'fun')
             and (
               lower(trim(coalesce(c.unit, ''))) = any(e.aliases)
               or lower(trim(coalesce(c.title, ''))) = any(e.aliases)
             )
           )
        order by (e.id = c.exercise_id) desc nulls last, e.sort_order asc
        limit 1
      ) ex on true
      where l.user_id = v_member.id
        and l.deleted_at is null
        and c.type in ('counter', 'timer')
        and l.delta_value > 0
        and (
          s.host_id = v_member.id
          or exists (
            select 1
            from public.session_participants sp
            where sp.session_id = s.id and sp.user_id = v_member.id
          )
        )
        and (
          v_period = 'all_time'
          or date_trunc('month', coalesce(s.started_at, s.created_at) at time zone 'UTC') = v_month_start
        )
    ),
    grouped_ex as (
      select
        ex_key,
        max(ex_label) as ex_label,
        min(kind) as kind,
        round(sum(val)) as total,
        count(distinct session_id)::int as sessions_count
      from resolved_logs
      group by ex_key
    )
    select g.ex_label
    into v_top_exercise_label
    from grouped_ex g
    order by (case when g.kind = 'counter' then 0 else 1 end) asc, g.total desc, g.sessions_count desc, g.ex_label asc
    limit 1;

    v_members := v_members || jsonb_build_array(
      jsonb_build_object(
        'profile', jsonb_build_object(
          'id', v_member.id,
          'display_name', v_member.display_name,
          'avatar_url', v_member.avatar_url,
          'friend_code', v_member.friend_code,
          'featured_highlights', v_member.featured_highlights,
          'created_at', v_member.created_at
        ),
        'is_self', (v_member.id = v_viewer_id),
        'total_sessions', v_total_sessions,
        'completed_sessions', v_completed_sessions,
        'total_hours_played', round((v_total_seconds_played / 3600.0)::numeric, 1),
        'total_reps', round(v_total_reps),
        'total_actions', v_total_actions,
        'active_week_streak', coalesce(v_active_week_streak, 0),
        'mvp_wins_count', v_mvp_wins_count,
        'top_exercise_label', v_top_exercise_label
      )
    );
  end loop;

  return jsonb_build_object(
    'period', v_period,
    'generated_at', now(),
    'members', v_members
  );
end;
$$;

grant execute on function public.get_friends_league(text) to authenticated;

-- ============================================================================
-- RushDéfis — Migration 20270101000004 : Notifications Web Push (VAPID)
-- Idempotente : peut être exécutée plusieurs fois sans risque sur une base
-- déjà initialisée avec schema.sql ou les migrations précédentes.
-- ============================================================================

-- 1. TABLE PUSH_SUBSCRIPTIONS
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions(user_id);

-- 2. TRIGGER UPDATED_AT AUTOMATIQUE
create or replace function public.set_push_subscriptions_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_push_subscriptions_updated_at on public.push_subscriptions;
create trigger trg_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_push_subscriptions_updated_at();

-- 3. ROW LEVEL SECURITY (accès strictement restreint au propriétaire)
alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on table public.push_subscriptions to authenticated;

