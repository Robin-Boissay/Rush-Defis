-- ============================================================================
-- RushDéfis — Compétitif Solo « Au chrono » (classement au temps réalisé)
-- Migration idempotente : ranking_rule sur sessions + session_elapsed_seconds
-- sur progress_logs + support des courses sans limite de temps (duration_seconds = 0)
-- ============================================================================

-- 1. Colonne ranking_rule sur public.sessions ('points' par défaut, 'time' pour course au chrono)
alter table public.sessions
  add column if not exists ranking_rule text not null default 'points';

do $$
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
end $$;

-- Autoriser duration_seconds = 0 (sans limite de temps en mode course au chrono)
alter table public.sessions
  drop constraint if exists sessions_duration_seconds_check;

alter table public.sessions
  add constraint sessions_duration_seconds_check
  check (duration_seconds >= 0);

-- 2. Colonne session_elapsed_seconds sur public.progress_logs
alter table public.progress_logs
  add column if not exists session_elapsed_seconds int;

-- Trigger serveur BEFORE INSERT : horodate le temps écoulé de session de manière fiable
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

-- Protéger session_elapsed_seconds contre toute falsification après insertion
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

-- 3. Mettre à jour auto_complete_session pour ne pas plafonner à 0 quand duration_seconds = 0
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
