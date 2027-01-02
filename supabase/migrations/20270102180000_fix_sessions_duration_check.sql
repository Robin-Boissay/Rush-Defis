-- ============================================================================
-- RushDéfis — Correctif contrainte duration_seconds >= 0 & ranking_rule
-- Idempotent : fonctionne même si la contrainte CHECK existante porte un nom
-- personnalisé ou si schema.sql avait été exécuté sans dropper l'ancienne règle.
-- ============================================================================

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
