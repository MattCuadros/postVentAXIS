-- 0033: lectura más rápida para Jefe PostVenta, Supervisor, Propietario y Administrador de obra.
--
-- Las políticas de lectura llamaban una función por cada fila (project_in_user_zone, unit_in_user_zone,
-- has_access_to_unit, user_linked_to_zone, user_has_access_in_project, unit_in_user_projects): cada
-- llamada vuelve a buscar las zonas de la persona y recorre unidades. Para el Coordinador la política
-- se resuelve sin esas funciones, por eso a él la carga inicial (load_state) le tomaba unos 35 ms y a
-- un Jefe PostVenta unos 250 ms (medido en producción el 2026-12-23), y lo mismo en cada relectura.
--
-- Ahora cada política pregunta "¿está este id en el conjunto de lo que puedo ver?": el conjunto se
-- calcula una sola vez por consulta (funciones my_*_ids) y se compara contra él. Las reglas de quién
-- ve qué NO cambian: cada conjunto es exactamente lo que la función por fila respondía con true.
-- Las funciones por fila se conservan (las usan sync_entities, cierre de obra y Storage).

create or replace function public.my_zone_project_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id from public.projects p where p.zone_id in (select public.zones_of_user())
$$;

create or replace function public.my_zone_unit_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id from public.units u join public.projects p on p.id = u.project_id
  where p.zone_id in (select public.zones_of_user())
$$;

-- Personas ligadas a unidades de mis zonas (titular o responsable): equivale a user_linked_to_zone().
create or replace function public.my_zone_linked_user_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select u.owner_id from public.units u join public.projects p on p.id = u.project_id
  where p.zone_id in (select public.zones_of_user()) and u.owner_id is not null
  union
  select r.user_id from public.unit_responsibles r
  join public.units u on u.id = r.unit_id join public.projects p on p.id = u.project_id
  where p.zone_id in (select public.zones_of_user())
$$;

-- Unidades a las que tengo acceso como titular, responsable o comité: equivale a has_access_to_unit()
-- (migraciones 0018 y 0019; espacios comunes solo para el administrador del recinto o comité).
create or replace function public.my_accessible_unit_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id
  from public.units u
  join public.users me on me.auth_user_id = (select auth.uid())
  where (
      u.type::text <> 'ESPACIO_COMUN' and (
        u.owner_id = me.id
        or exists (select 1 from public.unit_responsibles r where r.unit_id = u.id and r.user_id = me.id)
      )
    )
    or exists (
      select 1 from public.unit_responsibles r
      join public.units ru on ru.id = r.unit_id
      where r.user_id = me.id and r.relation = 'ADMIN_COMITE' and ru.project_id = u.project_id
    )
$$;

-- Obras donde tengo al menos una unidad accesible: equivale a user_has_access_in_project().
create or replace function public.my_accessible_project_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct u.project_id from public.units u where u.id in (select public.my_accessible_unit_ids())
$$;

-- Unidades de mis obras (administrador de obra): equivale a unit_in_user_projects().
create or replace function public.my_project_unit_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id from public.units u where u.project_id in (select public.projects_of_user())
$$;

revoke execute on function
  public.my_zone_project_ids(), public.my_zone_unit_ids(), public.my_zone_linked_user_ids(),
  public.my_accessible_unit_ids(), public.my_accessible_project_ids(), public.my_project_unit_ids()
from public, anon;
grant execute on function
  public.my_zone_project_ids(), public.my_zone_unit_ids(), public.my_zone_linked_user_ids(),
  public.my_accessible_unit_ids(), public.my_accessible_project_ids(), public.my_project_unit_ids()
to authenticated;

alter policy projects_read on public.projects using (
  (select (public.current_app_user()).role) = any (array['ADMIN'::public.app_role, 'GERENTE'::public.app_role])
  or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
      and id in (select public.my_zone_project_ids()))
  or ((select (public.current_app_user()).role) = 'ADMIN_OBRA'::public.app_role and id in (select public.projects_of_user()))
  or ((select (public.current_app_user()).role) = 'PROPIETARIO'::public.app_role and id in (select public.my_accessible_project_ids()))
);

alter policy units_read on public.units using (
  (select (public.current_app_user()).role) = any (array['ADMIN'::public.app_role, 'GERENTE'::public.app_role])
  or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
      and project_id in (select public.my_zone_project_ids()))
  or ((select (public.current_app_user()).role) = 'ADMIN_OBRA'::public.app_role and project_id in (select public.projects_of_user()))
  or ((select (public.current_app_user()).role) = 'PROPIETARIO'::public.app_role and id in (select public.my_accessible_unit_ids()))
);

alter policy tickets_read on public.tickets using (
  (select (public.current_app_user()).role) = any (array['ADMIN'::public.app_role, 'GERENTE'::public.app_role])
  or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
      and unit_id in (select public.my_zone_unit_ids()))
  or ((select (public.current_app_user()).role) = 'PROPIETARIO'::public.app_role and unit_id in (select public.my_accessible_unit_ids()))
  or ((select (public.current_app_user()).role) = 'ADMIN_OBRA'::public.app_role and unit_id in (select public.my_project_unit_ids()))
);

alter policy unit_responsibles_read on public.unit_responsibles using (
  (select (public.current_app_user()).role) = any (array['ADMIN'::public.app_role, 'GERENTE'::public.app_role])
  or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
      and unit_id in (select public.my_zone_unit_ids()))
  or ((select (public.current_app_user()).role) = 'PROPIETARIO'::public.app_role and unit_id in (select public.my_accessible_unit_ids()))
);

alter policy users_read on public.users using (
  (select (public.current_app_user()).role) = any (array['ADMIN'::public.app_role, 'GERENTE'::public.app_role])
  or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
      and (id = (select (public.current_app_user()).id) or id in (select public.my_zone_linked_user_ids())))
  or ((select (public.current_app_user()).role) = 'PROPIETARIO'::public.app_role and id = (select (public.current_app_user()).id))
  or ((select (public.current_app_user()).role) = 'ADMIN_OBRA'::public.app_role and id = (select (public.current_app_user()).id))
);

alter policy project_representatives_read on public.project_representatives using (
  (select (public.current_app_user()).role) = 'ADMIN'::public.app_role
  or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
      and project_id in (select public.my_zone_project_ids()))
);
