-- 0024: perfil Supervisor. Atiende requerimientos de sus zonas como el Jefe PostVenta (revisión,
-- visita, equipo, programación, ejecución, recepción; ingresa requerimientos a mano o desde un
-- documento), pero no crea obras, unidades ni usuarios, ni gestiona responsables o equipos. No ve
-- estadísticas, cierre de obra ni solicitudes de acceso.
-- Se aplica en dos pasos: un valor nuevo de enum no puede usarse en la misma transacción que lo crea.

-- Paso 1 (transacción propia)
alter type public.app_role add value if not exists 'SUPERVISOR';

-- Paso 2
-- Lectura: lo mismo que el Jefe PostVenta en sus zonas (obras, unidades, requerimientos y lo que
-- cuelga de ellos, responsables, usuarios ligados a la zona, equipos, zonas y representante).
do $$
declare
  pol record;
  old_enc constant text := '(( SELECT (current_app_user()).role AS role) = ''ENCARGADO''::app_role)';
  new_enc constant text := '(( SELECT (current_app_user()).role AS role) = ANY (ARRAY[''ENCARGADO''::app_role, ''SUPERVISOR''::app_role]))';
  old_staff constant text := 'ARRAY[''ADMIN''::app_role, ''ENCARGADO''::app_role, ''GERENTE''::app_role]';
  new_staff constant text := 'ARRAY[''ADMIN''::app_role, ''ENCARGADO''::app_role, ''GERENTE''::app_role, ''SUPERVISOR''::app_role]';
  q text;
begin
  for pol in
    select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and (tablename, policyname) in (
      ('projects', 'projects_read'), ('units', 'units_read'), ('tickets', 'tickets_read'),
      ('unit_responsibles', 'unit_responsibles_read'), ('users', 'users_read'), ('work_crews', 'crews_read'),
      ('user_zones', 'user_zones_read'), ('ticket_special_cases', 'special_cases_read'),
      ('project_representatives', 'project_representatives_read'))
  loop
    q := replace(replace(pol.qual, old_enc, new_enc), old_staff, new_staff);
    if q = pol.qual then raise exception 'política % de % sin cambios', pol.policyname, pol.tablename; end if;
    execute format('alter policy %I on public.%I using (%s)', pol.policyname, pol.tablename, q);
  end loop;
end $$;

-- Escritura: el Supervisor solo escribe requerimientos y su historial en sus zonas. Usuarios,
-- obras, unidades, equipos y responsables ya rechazan cualquier perfil que no sea ADMIN o ENCARGADO.
do $$
declare
  def text := pg_get_functiondef('public.sync_entities(jsonb)'::regprocedure);
  m_tickets constant text := 'elsif me.role = ''ENCARGADO'' then
      if not public.in_zones(public.zone_of_unit(r->>''unitId''), my_zones) then';
  m_history constant text := 'or (me.role = ''ENCARGADO'' and public.in_zones(public.zone_of_ticket(r->>''ticketId''), my_zones))';
begin
  if position(m_tickets in def) = 0 or position(m_history in def) = 0 then
    raise exception 'sync_entities: no se encontró el punto a modificar';
  end if;
  def := replace(def, m_tickets, 'elsif me.role in (''ENCARGADO'', ''SUPERVISOR'') then
      if not public.in_zones(public.zone_of_unit(r->>''unitId''), my_zones) then');
  def := replace(def, m_history, 'or (me.role in (''ENCARGADO'', ''SUPERVISOR'') and public.in_zones(public.zone_of_ticket(r->>''ticketId''), my_zones))');
  execute def;
end $$;
