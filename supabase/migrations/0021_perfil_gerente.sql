-- 0021: perfil Gerente (solo lectura de todas las zonas) y "Coordinador" como nombre visible del ADMIN.
-- Se aplica en dos pasos: un valor nuevo de enum no puede usarse en la misma transacción que lo crea.

-- Paso 1 (transacción propia)
alter type public.app_role add value if not exists 'GERENTE';

-- Paso 2
-- Lectura: el Gerente lee lo mismo que el Coordinador en obras, unidades, requerimientos (y lo que
-- cuelga de ellos por EXISTS), responsables, usuarios, equipos y zonas/obras de usuarios. No lee el
-- representante de la obra ni el cierre de obra.
do $$
declare
  pol record;
  old_admin constant text := '(( SELECT (current_app_user()).role AS role) = ''ADMIN''::app_role)';
  new_admin constant text := '(( SELECT (current_app_user()).role AS role) = ANY (ARRAY[''ADMIN''::app_role, ''GERENTE''::app_role]))';
  old_staff constant text := 'ARRAY[''ADMIN''::app_role, ''ENCARGADO''::app_role]';
  new_staff constant text := 'ARRAY[''ADMIN''::app_role, ''ENCARGADO''::app_role, ''GERENTE''::app_role]';
  q text;
begin
  for pol in
    select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and (tablename, policyname) in (
      ('projects', 'projects_read'), ('units', 'units_read'), ('tickets', 'tickets_read'),
      ('unit_responsibles', 'unit_responsibles_read'), ('users', 'users_read'), ('work_crews', 'crews_read'),
      ('crew_projects', 'crew_projects_read'), ('user_zones', 'user_zones_read'), ('user_projects', 'user_projects_read'),
      ('ticket_special_cases', 'special_cases_read'))
  loop
    q := replace(replace(pol.qual, old_admin, new_admin), old_staff, new_staff);
    if q = pol.qual then raise exception 'política % de % sin cambios', pol.policyname, pol.tablename; end if;
    execute format('alter policy %I on public.%I using (%s)', pol.policyname, pol.tablename, q);
  end loop;
end $$;

-- Escritura: el Gerente es solo lectura (como el administrador de obra).
do $$
declare
  def text := pg_get_functiondef('public.sync_entities(jsonb)'::regprocedure);
  marker constant text := 'if me.role = ''ADMIN_OBRA'' then raise exception ''%: el administrador de obra es solo lectura'', deny using errcode = ''42501''; end if;';
begin
  if position(marker in def) = 0 then raise exception 'sync_entities: no se encontró el control de solo lectura'; end if;
  def := replace(def, marker, marker || E'\n  if me.role = ''GERENTE'' then raise exception ''%: el Gerente es solo lectura'', deny using errcode = ''42501''; end if;');
  def := replace(def, 'solo el superadministrador gestiona obras', 'solo el Coordinador gestiona obras');
  execute def;
end $$;
