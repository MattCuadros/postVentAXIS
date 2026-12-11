-- El administrador del comité o del edificio (unit_responsibles.relation = 'ADMIN_COMITE') actúa por
-- todo el recinto: asignado en cualquier unidad de la obra, ve, ingresa y firma requerimientos de
-- todas sus unidades. has_access_to_unit() es la regla que usan las políticas RLS (units, tickets,
-- unit_responsibles) y sync_entities() para el perfil PROPIETARIO.
create or replace function public.has_access_to_unit(target_unit_id text)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.units u
    join public.users me on me.auth_user_id = (select auth.uid())
    where u.id = target_unit_id
      and (
        u.owner_id = me.id
        or exists (select 1 from public.unit_responsibles r where r.unit_id = u.id and r.user_id = me.id)
        or exists (
          select 1 from public.unit_responsibles r
          join public.units ru on ru.id = r.unit_id
          where r.user_id = me.id and r.relation = 'ADMIN_COMITE' and ru.project_id = u.project_id
        )
      )
  )
$$;
