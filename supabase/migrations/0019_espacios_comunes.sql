-- 0019: espacios comunes de la obra.
-- Una unidad de tipo ESPACIO_COMUN (quincho, sala multiuso, piscina…) no tiene propietario: la gestiona
-- solo el administrador del recinto o presidente del comité (responsable ADMIN_COMITE asignado en
-- cualquier unidad de la misma obra). Nadie más (titulares, familiares, representantes) la ve ni
-- ingresa requerimientos en ella. El personal Axis sigue operando según su perfil y zona.
-- Las comparaciones usan type::text para poder crear el valor y usarlo en la misma transacción.

alter type public.unit_type add value if not exists 'ESPACIO_COMUN';

alter table public.units drop constraint if exists units_espacio_comun_sin_propietario;
alter table public.units add constraint units_espacio_comun_sin_propietario
  check (type::text <> 'ESPACIO_COMUN' or owner_id is null);

create or replace function public.has_access_to_unit(target_unit_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.units u
    join public.users me on me.auth_user_id = (select auth.uid())
    where u.id = target_unit_id
      and (
        (u.type::text <> 'ESPACIO_COMUN' and (
          u.owner_id = me.id
          or exists (select 1 from public.unit_responsibles r where r.unit_id = u.id and r.user_id = me.id)
        ))
        or exists (
          select 1 from public.unit_responsibles r
          join public.units ru on ru.id = r.unit_id
          where r.user_id = me.id and r.relation = 'ADMIN_COMITE' and ru.project_id = u.project_id
        )
      )
  )
$$;

-- En un espacio común solo se asigna al administrador del recinto o presidente del comité.
create or replace function public.check_common_area_responsible()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.relation::text <> 'ADMIN_COMITE'
     and exists (select 1 from public.units u where u.id = new.unit_id and u.type::text = 'ESPACIO_COMUN') then
    raise exception 'ESPACIO_COMUN: solo el administrador del recinto o presidente del comité puede ser responsable de un espacio común'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists unit_responsibles_common_area on public.unit_responsibles;
create trigger unit_responsibles_common_area
  before insert or update on public.unit_responsibles
  for each row execute function public.check_common_area_responsible();
