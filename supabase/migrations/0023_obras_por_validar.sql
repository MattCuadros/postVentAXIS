-- 0023: el Jefe PostVenta crea obras de sus zonas; quedan pendientes de validación del Coordinador.
--
-- projects.approval_status: APROBADA (por defecto, incluye todas las obras existentes), PENDIENTE o RECHAZADA.
-- Mientras no esté aprobada se le pueden cargar unidades y propietarios, pero no requerimientos.
-- El Jefe PostVenta solo crea obras PENDIENTES en sus zonas y solo edita (o reenvía) las suyas que
-- no estén aprobadas; aprobar, rechazar y editar una obra aprobada es solo del Coordinador.

alter table public.projects add column if not exists approval_status text not null default 'APROBADA';
alter table public.projects drop constraint if exists projects_approval_status_valido;
alter table public.projects add constraint projects_approval_status_valido check (approval_status in ('APROBADA', 'PENDIENTE', 'RECHAZADA'));
alter table public.projects add column if not exists requested_by_id text;
alter table public.projects add column if not exists rejection_reason text;
alter table public.projects drop constraint if exists projects_rejection_reason_largo;
alter table public.projects add constraint projects_rejection_reason_largo check (rejection_reason is null or char_length(rejection_reason) <= 500);

-- load_state: estado de validación de cada obra.
do $$
declare
  def text := pg_get_functiondef('public.load_state()'::regprocedure);
  marker text := '''location'', jsonb_build_object(''lat'', p.latitude, ''lng'', p.longitude),';
begin
  if position(marker in def) = 0 then raise exception 'load_state: no se encontró el punto a modificar'; end if;
  def := replace(def, marker, marker || E'\n      ''approvalStatus'', nullif(p.approval_status, ''APROBADA''), ''requestedById'', p.requested_by_id, ''rejectionReason'', p.rejection_reason,');
  execute def;
end $$;

-- sync_entities: permisos de obras y bloqueo de requerimientos en obras no aprobadas.
do $$
declare
  def text := pg_get_functiondef('public.sync_entities(jsonb)'::regprocedure);
  m1 text := 'if me.role <> ''ADMIN'' then raise exception ''%: solo el Coordinador gestiona obras'', deny using errcode = ''42501''; end if;';
  m2 text := 'insert into public.projects (id, name, code, type, zone_id, address, commune, latitude, longitude)';
  m3 text := '(r->''location''->>''lat'')::float8, (r->''location''->>''lng'')::float8)';
  m4 text := 'address = excluded.address, commune = excluded.commune, latitude = excluded.latitude, longitude = excluded.longitude;';
  m5 text := 'if r ? ''representative'' then';
  m6 text := 'insert into public.tickets (id, folio, unit_id,';
begin
  if position(m1 in def) = 0 or position(m2 in def) = 0 or position(m3 in def) = 0 or position(m4 in def) = 0
     or position(m5 in def) = 0 or position(m6 in def) = 0 then
    raise exception 'sync_entities: no se encontró el punto a modificar';
  end if;
  def := replace(def, m1, $r$if me.role = 'ENCARGADO' then
      if not public.in_zones(r->>'zoneId', my_zones) then
        raise exception '%: obra fuera de tus zonas', deny using errcode = '42501';
      end if;
      if exists (select 1 from public.projects x where x.id = r->>'id'
                 and (x.approval_status = 'APROBADA' or not public.in_zones(x.zone_id, my_zones))) then
        raise exception '%: solo el Coordinador edita obras aprobadas', deny using errcode = '42501';
      end if;
      if coalesce(r->>'approvalStatus', 'APROBADA') <> 'PENDIENTE' or r->>'requestedById' is distinct from me.id then
        raise exception '%: la obra queda pendiente de validación del Coordinador', deny using errcode = '42501';
      end if;
    elsif me.role <> 'ADMIN' then
      raise exception '%: solo el Coordinador gestiona obras', deny using errcode = '42501';
    end if;$r$);
  def := replace(def, m2, 'insert into public.projects (id, name, code, type, zone_id, address, commune, latitude, longitude, approval_status, requested_by_id, rejection_reason)');
  def := replace(def, m3, $r$(r->'location'->>'lat')::float8, (r->'location'->>'lng')::float8,
            coalesce(r->>'approvalStatus', 'APROBADA'), r->>'requestedById', nullif(btrim(r->>'rejectionReason'), ''))$r$);
  def := replace(def, m4, 'address = excluded.address, commune = excluded.commune, latitude = excluded.latitude, longitude = excluded.longitude, approval_status = excluded.approval_status, requested_by_id = excluded.requested_by_id, rejection_reason = excluded.rejection_reason;');
  def := replace(def, m5, 'if me.role = ''ADMIN'' and r ? ''representative'' then');
  def := replace(def, m6, $r$if old_ticket.id is null and exists (select 1 from public.units u join public.projects x on x.id = u.project_id
                                         where u.id = r->>'unitId' and x.approval_status <> 'APROBADA') then
      raise exception '%: la obra está pendiente de validación del Coordinador', deny using errcode = '42501';
    end if;
    $r$ || m6);
  execute def;
end $$;
