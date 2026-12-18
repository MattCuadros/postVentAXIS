-- Avance del Onboarding de cada persona, para la lista de Usuarios del Coordinador (2026-12-18).
--
-- onboarding_progress_by_user(): por cada usuario, cuántas cápsulas activas le corresponden a su
-- perfil (roles de training_capsules) y cuántas de ellas ya vio. Solo responde al Coordinador
-- (ADMIN); a cualquier otro perfil le devuelve una lista vacía. Es security definer porque el
-- Coordinador no necesariamente puede leer las cápsulas de otros perfiles (la RLS de
-- training_capsules solo deja leer las del propio perfil), y solo entrega conteos: ni títulos ni
-- rutas de videos.
--
-- Tiempo real: capsule_progress se agrega a la publicación supabase_realtime. Realtime respeta la
-- RLS de la tabla (cada persona recibe solo su avance; el ADMIN, el de todos), así la lista de
-- Usuarios se actualiza cuando alguien termina una cápsula.

create or replace function public.onboarding_progress_by_user() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when (public.current_app_user()).role = 'ADMIN' then coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', u.id,
      'total', counts.total,
      'seen', counts.seen,
      'lastSeenAt', public.iso(counts.last_seen_at)
    ))
    from public.users u
    cross join lateral (
      select
        count(c.id)::int as total,
        count(p.capsule_id)::int as seen,
        max(p.seen_at) as last_seen_at
      from public.training_capsules c
      left join public.capsule_progress p on p.capsule_id = c.id and p.user_id = u.id
      where c.active and u.role = any (c.roles)
    ) counts
  ), '[]'::jsonb) else '[]'::jsonb end
$$;

revoke execute on function public.onboarding_progress_by_user() from public, anon;
grant execute on function public.onboarding_progress_by_user() to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'capsule_progress'
  ) then
    alter publication supabase_realtime add table public.capsule_progress;
  end if;
end $$;
