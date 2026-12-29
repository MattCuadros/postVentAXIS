-- Unidades propias por índice: antes se recorrían todas las unidades preguntando una por una; ahora se
-- parte de la persona (titular, responsable, comité). Misma regla de acceso y mismo resultado: se comparó
-- con los 140 usuarios reales (266 accesos, sin diferencias) antes de aplicarla.
-- Para volver atrás: la versión anterior está en 0033_lectura_rapida_por_perfil.sql.
create or replace function public.my_accessible_unit_ids() returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  with me as materialized (select id from public.users where auth_user_id = (select auth.uid()))
  select u.id from public.units u join me on u.owner_id = me.id where u.type::text <> 'ESPACIO_COMUN'
  union
  select u.id from public.unit_responsibles r join me on r.user_id = me.id join public.units u on u.id = r.unit_id
  where u.type::text <> 'ESPACIO_COMUN'
  union
  select u.id from public.unit_responsibles r join me on r.user_id = me.id
  join public.units ru on ru.id = r.unit_id join public.units u on u.project_id = ru.project_id
  where r.relation = 'ADMIN_COMITE'
$$;
