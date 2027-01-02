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
