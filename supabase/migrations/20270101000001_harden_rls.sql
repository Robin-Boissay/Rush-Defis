-- ============================================================================
-- RushDéfis — Migration 20270101000001 : Durcissement RLS & triggers de garde
-- Idempotente : peut être exécutée plusieurs fois sans risque sur une base
-- déjà initialisée avec 20270101000000_baseline.sql (ou schema.sql).
-- ============================================================================

-- 1. PROFILES : visibilité restreinte au propriétaire, aux amis (pending/accepted)
--    et aux co-participants d'une session (find_profile_by_friend_code reste intact)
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

grant execute on function public.can_view_profile(uuid) to authenticated;

drop policy if exists "profiles_select_auth" on public.profiles;
create policy "profiles_select_auth" on public.profiles
  for select to authenticated
  using (public.can_view_profile(id));

-- 2. FRIENDSHIPS : demande initiale forcément 'pending', seul le destinataire peut accepter,
--    et champs identitaires/horodatage immuables sur UPDATE
drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own" on public.friendships
  for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');

drop policy if exists "friendships_update_addressee" on public.friendships;
create policy "friendships_update_addressee" on public.friendships
  for update to authenticated
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid() and status = 'accepted');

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

-- 3. SESSION PARTICIPANTS : INSERT direct réservé à l'hôte (les membres passent par
--    join_session_by_code), UPDATE encadré par WITH CHECK + trigger anti-escalade de rôle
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

-- 4. PROGRESS LOGS : UPDATE limité au propriétaire ou à l'hôte (avec WITH CHECK)
--    et strictement restreint au champ deleted_at (soft-delete uniquement)
drop policy if exists "logs_update_owner_or_host" on public.progress_logs;
create policy "logs_update_owner_or_host" on public.progress_logs
  for update to authenticated
  using (user_id = auth.uid() or public.is_session_host(session_id))
  with check (user_id = auth.uid() or public.is_session_host(session_id));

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
