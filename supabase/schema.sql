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
  created_at timestamptz not null default now()
);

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

-- Création automatique du profil lors de la première connexion Google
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
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    split_part(coalesce(new.email, 'Joueur'), '@', 1)
  );
  avatar := coalesce(
    new.raw_user_meta_data->>'avatar_url',
    new.raw_user_meta_data->>'picture'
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
  status text not null check (status in ('waiting', 'active', 'paused', 'completed')) default 'waiting',
  duration_seconds int not null check (duration_seconds > 0),
  started_at timestamptz,
  paused_at timestamptz,
  ended_at timestamptz,
  elapsed_seconds_before_pause int not null default 0,
  invite_code text unique not null,
  is_template boolean not null default false,
  created_at timestamptz not null default now()
);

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
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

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

-- Rejoindre une session via son code court (ex: RUSH-9X4B)
create or replace function public.join_session_by_code(p_invite_code text, p_team_name text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select id into v_session_id
  from public.sessions
  where upper(invite_code) = upper(trim(p_invite_code))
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

  v_elapsed := least(
    v_session.duration_seconds,
    greatest(0, coalesce(v_session.elapsed_seconds_before_pause, 0) + v_running)
  );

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

-- PROFILES : tout utilisateur connecté peut lire les profils publics (pseudo/avatar) et créer/modifier le sien
drop policy if exists "profiles_select_auth" on public.profiles;
create policy "profiles_select_auth" on public.profiles
  for select to authenticated using (true);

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
  with check (requester_id = auth.uid());

drop policy if exists "friendships_update_addressee" on public.friendships;
create policy "friendships_update_addressee" on public.friendships
  for update to authenticated
  using (addressee_id = auth.uid() or requester_id = auth.uid());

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

drop policy if exists "participants_insert_host_or_self" on public.session_participants;
create policy "participants_insert_host_or_self" on public.session_participants
  for insert to authenticated
  with check (public.is_session_host(session_id) or user_id = auth.uid());

drop policy if exists "participants_update_host_or_self" on public.session_participants;
create policy "participants_update_host_or_self" on public.session_participants
  for update to authenticated
  using (public.is_session_host(session_id) or user_id = auth.uid());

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
  using (user_id = auth.uid() or public.is_session_host(session_id));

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
grant execute on function public.join_session_by_code(text, text) to authenticated;
grant execute on function public.find_profile_by_friend_code(text) to authenticated;
grant execute on function public.auto_complete_session(uuid) to authenticated;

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
  (
    'pushups',
    'Pompes',
    'pompes',
    'counter',
    '[5, 10, 20, 50]'::jsonb,
    array['pompe', 'pompes', 'pushup', 'pushups', 'push-up', 'push-ups', 'push up', 'push ups', 'pompes classiques', 'pompes diamant', 'pompes inclinees'],
    1
  ),
  (
    'squats',
    'Squats',
    'squats',
    'counter',
    '[10, 20, 25, 50]'::jsonb,
    array['squat', 'squats', 'air squat', 'air squats', 'squat saute', 'squats sautes', 'jump squat', 'jump squats', 'flexion', 'flexions'],
    2
  ),
  (
    'pullups',
    'Tractions',
    'tractions',
    'counter',
    '[1, 2, 5, 10]'::jsonb,
    array['traction', 'tractions', 'pullup', 'pullups', 'pull-up', 'pull-ups', 'pull up', 'pull ups', 'chinup', 'chinups', 'chin-up', 'chin-ups', 'chin up', 'chin ups'],
    3
  ),
  (
    'plank',
    'Gainage',
    'min',
    'timer',
    '[30, 60, 120]'::jsonb,
    array['gainage', 'planche', 'plank', 'planks', 'gainage ventral', 'gainage lateral', 'gainage abdo', 'gainage abdos'],
    4
  ),
  (
    'wall_sit',
    'Chaise',
    'min',
    'timer',
    '[30, 60, 120]'::jsonb,
    array['chaise', 'chaise murale', 'la chaise', 'wall sit', 'wall sits', 'wallsit', 'wall-sit', 'wall-sits'],
    5
  ),
  (
    'crunches',
    'Abdos',
    'abdos',
    'counter',
    '[10, 20, 30, 50]'::jsonb,
    array['abdo', 'abdos', 'abdominaux', 'abdominal', 'crunch', 'crunchs', 'crunches', 'abs'],
    6
  ),
  (
    'burpees',
    'Burpees',
    'burpees',
    'counter',
    '[5, 10, 15, 20]'::jsonb,
    array['burpee', 'burpees', 'burpie', 'burpies'],
    7
  ),
  (
    'lunges',
    'Fentes',
    'fentes',
    'counter',
    '[10, 20, 40]'::jsonb,
    array['fente', 'fentes', 'fentes alternees', 'fentes avant', 'fentes sautees', 'lunge', 'lunges'],
    8
  ),
  (
    'dips',
    'Dips',
    'dips',
    'counter',
    '[5, 10, 15, 25]'::jsonb,
    array['dip', 'dips', 'dips triceps', 'triceps dips'],
    9
  ),
  (
    'jumping_jacks',
    'Jumping Jacks',
    'sauts',
    'counter',
    '[20, 50, 100]'::jsonb,
    array['jumping jack', 'jumping jacks', 'jumping-jack', 'jumping-jacks', 'jumpingjack', 'jumpingjacks', 'sauts en etoile', 'saut en etoile'],
    10
  ),
  (
    'jump_rope',
    'Corde à sauter',
    'sauts',
    'counter',
    '[25, 50, 100, 200]'::jsonb,
    array['corde a sauter', 'corde', 'sauts corde', 'saut corde', 'sauts a la corde', 'saut a la corde', 'jump rope', 'jumprope', 'jump-rope', 'skipping', 'skipping rope', 'double under', 'double unders'],
    11
  ),
  (
    'sit_ups',
    'Sit-ups',
    'sit-ups',
    'counter',
    '[10, 20, 30, 50]'::jsonb,
    array['situp', 'situps', 'sit-up', 'sit-ups', 'sit up', 'sit ups', 'releve de buste', 'releves de buste'],
    12
  ),
  (
    'mountain_climbers',
    'Mountain Climbers',
    'reps',
    'counter',
    '[10, 20, 40, 50]'::jsonb,
    array['mountain climber', 'mountain climbers', 'mountain-climber', 'mountain-climbers', 'mountainclimber', 'mountainclimbers', 'grimpeur', 'grimpeurs'],
    13
  ),
  (
    'high_knees',
    'Montées de genoux',
    'montées',
    'counter',
    '[20, 40, 60, 100]'::jsonb,
    array['montee de genou', 'montee de genoux', 'montees de genoux', 'genoux hauts', 'high knee', 'high knees', 'high-knee', 'high-knees'],
    14
  ),
  (
    'running',
    'Course à pied',
    'km',
    'counter',
    '[1, 2, 3, 5]'::jsonb,
    array['course', 'course a pied', 'courir', 'footing', 'jogging', 'running', 'run', 'runs', 'tapis de course', 'course en relais'],
    15
  )
on conflict (id) do update set
  name = excluded.name,
  default_unit = excluded.default_unit,
  default_type = excluded.default_type,
  default_quick_steps = excluded.default_quick_steps,
  aliases = excluded.aliases,
  sort_order = excluded.sort_order;

