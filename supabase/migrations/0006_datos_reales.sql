-- Datos reales en Supabase: la app conserva su lógica (reducer en el navegador) y cada cambio
-- sobre datos reales pasa por `sync_entities`, que valida permisos por rol y escribe todo en una
-- sola transacción. La lectura (`load_state`) es security invoker: la filtran las políticas RLS.

-- Categorías de falla: datos de referencia compartidos (mismos ids que la app).
insert into public.ticket_categories (id, name) values
 ('c-sanitarias','Sanitarias'),('c-ceramicas','Cerámicas'),('c-ventanas','Ventanas'),('c-techo','Techo'),
 ('c-pintura','Pintura'),('c-puertas','Puertas'),('c-pisos','Pisos'),('c-muros','Muros y tabiques'),
 ('c-calefaccion','Calefacción y gas'),('c-otros','Otros')
on conflict (id) do update set name = excluded.name;

-- ---------- Lectura ----------
create function public.iso(ts timestamptz) returns text language sql immutable set search_path = public, pg_temp as
$$ select to_char(ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

create function public.load_state() returns jsonb
language sql stable security invoker set search_path = public, pg_temp as $$
select jsonb_build_object(
  'zones', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'code', z.code) order by z.id) from zones z), '[]'),
  'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.id) from ticket_categories c), '[]'),
  'users', coalesce((select jsonb_agg(jsonb_build_object(
      'id', u.id, 'name', u.name, 'email', u.email, 'phone', u.phone, 'role', u.role, 'active', u.active,
      'zoneIds', coalesce((select jsonb_agg(x.zone_id order by x.zone_id) from user_zones x where x.user_id = u.id), '[]'),
      'projectIds', coalesce((select jsonb_agg(x.project_id order by x.project_id) from user_projects x where x.user_id = u.id), '[]'))) from users u), '[]'),
  'projects', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'code', p.code, 'type', p.type, 'zoneId', p.zone_id, 'address', p.address, 'commune', p.commune,
      'location', jsonb_build_object('lat', p.latitude, 'lng', p.longitude))) from projects p), '[]'),
  'units', coalesce((select jsonb_agg(jsonb_build_object(
      'id', u.id, 'projectId', u.project_id, 'type', u.type, 'tower', u.tower, 'floor', u.floor, 'number', u.number, 'ownerId', u.owner_id,
      'provisionalDeliveryDate', u.provisional_delivery_date::text, 'municipalReceptionDate', u.municipal_reception_date::text,
      'deliveryDate', u.delivery_date::text)) from units u), '[]'),
  'unitResponsibles', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'unitId', r.unit_id, 'userId', r.user_id, 'relation', r.relation, 'relationNote', r.relation_note,
      'canSignConformity', r.can_sign_conformity, 'createdAt', iso(r.created_at), 'createdById', r.created_by_id)) from unit_responsibles r), '[]'),
  'crews', coalesce((select jsonb_agg(jsonb_build_object(
      'id', w.id, 'name', w.name, 'type', w.type, 'contactName', w.contact_name, 'phone', w.phone, 'zoneId', w.zone_id,
      'projectIds', coalesce((select jsonb_agg(x.project_id order by x.project_id) from crew_projects x where x.crew_id = w.id), '[]'))) from work_crews w), '[]'),
  'tickets', coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'folio', t.folio, 'unitId', t.unit_id, 'categoryId', t.category_id, 'reportedCategoryId', t.reported_category_id,
      'room', t.room, 'description', t.description, 'status', t.status, 'createdById', t.created_by_id, 'encargadoId', t.encargado_id,
      'crewId', t.crew_id, 'visitDate', t.visit_date::text, 'visitTime', to_char(t.visit_time, 'HH24:MI'),
      'scheduledDate', t.scheduled_date::text, 'scheduledTime', to_char(t.scheduled_time, 'HH24:MI'),
      'rejectionReason', t.rejection_reason, 'createdAt', iso(t.created_at), 'updatedAt', iso(t.updated_at),
      'media', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'url', m.url, 'type', m.type, 'durationSeconds', m.duration_seconds,
          'stage', m.stage, 'uploadedById', m.uploaded_by_id, 'createdAt', iso(m.created_at)) order by m.created_at) from ticket_media m where m.ticket_id = t.id), '[]'),
      'documents', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'fileName', d.file_name, 'size', d.size,
          'uploadedById', d.uploaded_by_id, 'uploadedAt', iso(d.uploaded_at)) order by d.uploaded_at) from ticket_documents d where d.ticket_id = t.id), '[]'),
      'externalRefs', coalesce((select jsonb_agg(e.ref order by e.ref) from ticket_external_refs e where e.ticket_id = t.id), '[]'),
      'specialCase', (select jsonb_build_object('reason', s.reason, 'markedById', s.marked_by_id, 'markedAt', iso(s.marked_at))
          from ticket_special_cases s where s.ticket_id = t.id))) from tickets t), '[]'),
  'statusHistory', coalesce((select jsonb_agg(jsonb_build_object(
      'id', h.id, 'ticketId', h.ticket_id, 'from', h.from_status, 'to', h.to_status, 'changedById', h.changed_by_id,
      'comment', h.comment, 'actorCapacity', h.actor_capacity, 'createdAt', iso(h.created_at))) from ticket_status_history h), '[]')
)
$$;

-- ---------- Escritura ----------
-- Zona de una obra (null si no existe).
create function public.zone_of_project(p_project_id text) returns text language sql stable security definer set search_path = public, pg_temp as
$$ select zone_id from public.projects where id = p_project_id $$;
create function public.zone_of_unit(p_unit_id text) returns text language sql stable security definer set search_path = public, pg_temp as
$$ select p.zone_id from public.units u join public.projects p on p.id = u.project_id where u.id = p_unit_id $$;
create function public.zone_of_ticket(p_ticket_id text) returns text language sql stable security definer set search_path = public, pg_temp as
$$ select public.zone_of_unit(t.unit_id) from public.tickets t where t.id = p_ticket_id $$;

-- Pertenencia a las zonas del actor; nulo (obra o unidad inexistente) cuenta como fuera.
create function public.in_zones(p_zone text, p_zones text[]) returns boolean language sql immutable set search_path = public, pg_temp as
$$ select coalesce(p_zone = any(p_zones), false) $$;

create function public.sync_entities(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
  my_zones text[];
  r jsonb;
  old_ticket public.tickets;
  old_user public.users;
  v_email text;
  deny constant text := 'SIN_PERMISO';
begin
  if me.id is null then raise exception '%: sin sesión del directorio', deny using errcode = '42501'; end if;
  if me.role = 'ADMIN_OBRA' then raise exception '%: el administrador de obra es solo lectura', deny using errcode = '42501'; end if;
  select coalesce(array_agg(zone_id), '{}') into my_zones from public.user_zones where user_id = me.id;

  -- Usuarios (directorio)
  for r in select * from jsonb_array_elements(coalesce(p->'users', '[]')) loop
    v_email := lower(trim(r->>'email'));
    select * into old_user from public.users where id = r->>'id';
    if me.role = 'ADMIN' then
      if r->>'id' = me.id and ((r->>'role') is distinct from 'ADMIN' or not coalesce((r->>'active')::boolean, true)) then
        raise exception '%: no puedes quitarte el rol ni desactivarte', deny using errcode = '42501';
      end if;
    elsif me.role = 'ENCARGADO' then
      if (r->>'role') is distinct from 'PROPIETARIO' or (old_user.id is not null and old_user.role <> 'PROPIETARIO') then
        raise exception '%: el encargado solo registra propietarios', deny using errcode = '42501';
      end if;
    else
      raise exception '%: no puedes registrar usuarios', deny using errcode = '42501';
    end if;
    if exists (select 1 from public.users u where lower(u.email) = v_email and u.id <> r->>'id') then
      raise exception 'CORREO_DUPLICADO: %', v_email using errcode = '23505';
    end if;
    insert into public.users (id, name, email, phone, role, active)
    values (r->>'id', trim(r->>'name'), v_email, coalesce(r->>'phone', ''), (r->>'role')::public.app_role, coalesce((r->>'active')::boolean, true))
    on conflict (id) do update set name = excluded.name, email = excluded.email, phone = excluded.phone, role = excluded.role, active = excluded.active;
    -- Un correo distinto ya no corresponde a la cuenta de Google vinculada.
    update public.users u set auth_user_id = null
    where u.id = r->>'id' and u.auth_user_id is not null
      and not exists (select 1 from auth.identities i where i.user_id = u.auth_user_id and lower(i.identity_data->>'email') = v_email);
    if me.role = 'ADMIN' then
      delete from public.user_zones where user_id = r->>'id';
      insert into public.user_zones (user_id, zone_id)
      select r->>'id', z.id from public.zones z where z.id in (select jsonb_array_elements_text(coalesce(r->'zoneIds', '[]')));
      delete from public.user_projects where user_id = r->>'id';
      insert into public.user_projects (user_id, project_id)
      select r->>'id', x.id from public.projects x where x.id in (select jsonb_array_elements_text(coalesce(r->'projectIds', '[]')));
    end if;
  end loop;

  -- Obras: solo el superadministrador
  for r in select * from jsonb_array_elements(coalesce(p->'projects', '[]')) loop
    if me.role <> 'ADMIN' then raise exception '%: solo el superadministrador gestiona obras', deny using errcode = '42501'; end if;
    insert into public.projects (id, name, code, type, zone_id, address, commune, latitude, longitude)
    values (r->>'id', r->>'name', r->>'code', (r->>'type')::public.project_type, r->>'zoneId', r->>'address', r->>'commune',
            (r->'location'->>'lat')::float8, (r->'location'->>'lng')::float8)
    on conflict (id) do update set name = excluded.name, code = excluded.code, type = excluded.type, zone_id = excluded.zone_id,
      address = excluded.address, commune = excluded.commune, latitude = excluded.latitude, longitude = excluded.longitude;
  end loop;
  -- Usuarios que referencian obras recién creadas (administrador de obra)
  if me.role = 'ADMIN' then
    for r in select * from jsonb_array_elements(coalesce(p->'users', '[]')) loop
      insert into public.user_projects (user_id, project_id)
      select r->>'id', x.id from public.projects x where x.id in (select jsonb_array_elements_text(coalesce(r->'projectIds', '[]')))
      on conflict do nothing;
    end loop;
  end if;

  -- Unidades
  for r in select * from jsonb_array_elements(coalesce(p->'units', '[]')) loop
    if not (me.role = 'ADMIN' or (me.role = 'ENCARGADO' and public.in_zones(public.zone_of_project(r->>'projectId'), my_zones)
            and public.in_zones(coalesce(public.zone_of_unit(r->>'id'), public.zone_of_project(r->>'projectId')), my_zones))) then
      raise exception '%: unidad fuera de tus zonas', deny using errcode = '42501';
    end if;
    insert into public.units (id, project_id, type, tower, floor, number, owner_id, provisional_delivery_date, municipal_reception_date, delivery_date)
    values (r->>'id', r->>'projectId', (r->>'type')::public.unit_type, r->>'tower', (r->>'floor')::int, r->>'number', r->>'ownerId',
            (r->>'provisionalDeliveryDate')::date, (r->>'municipalReceptionDate')::date, (r->>'deliveryDate')::date)
    on conflict (id) do update set project_id = excluded.project_id, type = excluded.type, tower = excluded.tower, floor = excluded.floor,
      number = excluded.number, owner_id = excluded.owner_id, provisional_delivery_date = excluded.provisional_delivery_date,
      municipal_reception_date = excluded.municipal_reception_date, delivery_date = excluded.delivery_date;
  end loop;

  -- Equipos de trabajo
  for r in select * from jsonb_array_elements(coalesce(p->'crews', '[]')) loop
    if not (me.role = 'ADMIN' or (me.role = 'ENCARGADO' and public.in_zones(r->>'zoneId', my_zones)
            and public.in_zones(coalesce((select zone_id from public.work_crews where id = r->>'id'), r->>'zoneId'), my_zones))) then
      raise exception '%: equipo fuera de tus zonas', deny using errcode = '42501';
    end if;
    insert into public.work_crews (id, name, type, contact_name, phone, zone_id)
    values (r->>'id', r->>'name', (r->>'type')::public.work_crew_type, r->>'contactName', r->>'phone', r->>'zoneId')
    on conflict (id) do update set name = excluded.name, type = excluded.type, contact_name = excluded.contact_name, phone = excluded.phone, zone_id = excluded.zone_id;
    delete from public.crew_projects where crew_id = r->>'id';
    insert into public.crew_projects (crew_id, project_id)
    select r->>'id', x.id from public.projects x where x.id in (select jsonb_array_elements_text(coalesce(r->'projectIds', '[]')));
  end loop;

  -- Requerimientos (y sus fotos, documentos, referencias y caso especial)
  for r in select * from jsonb_array_elements(coalesce(p->'tickets', '[]')) loop
    select * into old_ticket from public.tickets where id = r->>'id';
    if me.role = 'PROPIETARIO' then
      if not public.has_access_to_unit(coalesce(old_ticket.unit_id, r->>'unitId')) then raise exception '%: unidad ajena', deny using errcode = '42501'; end if;
      if old_ticket.id is null then
        if r->>'status' is distinct from 'INGRESADO' or r->>'createdById' is distinct from me.id then raise exception '%: ingreso inválido', deny using errcode = '42501'; end if;
      elsif not (old_ticket.status = 'EN_RECEPCION' and coalesce(r->>'status' in ('CERRADO', 'PROGRAMADO'), false)) then
        raise exception '%: solo puedes dar o rechazar la conformidad', deny using errcode = '42501';
      else
        update public.tickets set status = (r->>'status')::public.ticket_status, updated_at = now() where id = old_ticket.id;
        continue;
      end if;
    elsif me.role = 'ENCARGADO' then
      if not public.in_zones(public.zone_of_unit(r->>'unitId'), my_zones) then
        raise exception '%: requerimiento fuera de tus zonas', deny using errcode = '42501';
      end if;
      if old_ticket.id is not null and not public.in_zones(public.zone_of_unit(old_ticket.unit_id), my_zones) then
        raise exception '%: requerimiento fuera de tus zonas', deny using errcode = '42501';
      end if;
    end if;
    insert into public.tickets (id, folio, unit_id, category_id, reported_category_id, room, description, status, created_by_id, encargado_id,
      crew_id, visit_date, visit_time, scheduled_date, scheduled_time, rejection_reason, created_at, updated_at)
    values (r->>'id', r->>'folio', r->>'unitId', r->>'categoryId', r->>'reportedCategoryId', r->>'room', r->>'description',
      (r->>'status')::public.ticket_status, r->>'createdById', r->>'encargadoId', r->>'crewId', (r->>'visitDate')::date, (r->>'visitTime')::time,
      (r->>'scheduledDate')::date, (r->>'scheduledTime')::time, r->>'rejectionReason', (r->>'createdAt')::timestamptz, (r->>'updatedAt')::timestamptz)
    on conflict (id) do update set unit_id = excluded.unit_id, category_id = excluded.category_id, room = excluded.room,
      description = excluded.description, status = excluded.status, encargado_id = excluded.encargado_id, crew_id = excluded.crew_id,
      visit_date = excluded.visit_date, visit_time = excluded.visit_time, scheduled_date = excluded.scheduled_date,
      scheduled_time = excluded.scheduled_time, rejection_reason = excluded.rejection_reason;

    insert into public.ticket_media (id, ticket_id, url, type, duration_seconds, stage, uploaded_by_id, created_at)
    select m->>'id', r->>'id', m->>'url', (m->>'type')::public.ticket_media_type, (m->>'durationSeconds')::int,
           (m->>'stage')::public.ticket_media_stage, m->>'uploadedById', (m->>'createdAt')::timestamptz
    from jsonb_array_elements(coalesce(r->'media', '[]')) m
    where me.role <> 'PROPIETARIO' or m->>'uploadedById' = me.id
    on conflict (id) do nothing;
    if me.role <> 'PROPIETARIO' then
      insert into public.ticket_documents (id, ticket_id, kind, file_name, size, uploaded_by_id, uploaded_at)
      select d->>'id', r->>'id', (d->>'kind')::public.document_kind, d->>'fileName', (d->>'size')::bigint, d->>'uploadedById', (d->>'uploadedAt')::timestamptz
      from jsonb_array_elements(coalesce(r->'documents', '[]')) d
      on conflict (id) do nothing;
      insert into public.ticket_external_refs (ticket_id, ref)
      select r->>'id', e from jsonb_array_elements_text(coalesce(r->'externalRefs', '[]')) e
      on conflict do nothing;
      if jsonb_typeof(r->'specialCase') = 'object' then
        insert into public.ticket_special_cases (ticket_id, reason, marked_by_id, marked_at)
        values (r->>'id', r->'specialCase'->>'reason', r->'specialCase'->>'markedById', (r->'specialCase'->>'markedAt')::timestamptz)
        on conflict (ticket_id) do update set reason = excluded.reason, marked_by_id = excluded.marked_by_id, marked_at = excluded.marked_at;
      end if;
    end if;
  end loop;

  -- Historial de estados: solo se agrega, nunca se modifica
  for r in select * from jsonb_array_elements(coalesce(p->'statusHistory', '[]')) loop
    if not (me.role = 'ADMIN'
            or (me.role = 'ENCARGADO' and public.in_zones(public.zone_of_ticket(r->>'ticketId'), my_zones))
            or (me.role = 'PROPIETARIO' and r->>'changedById' is not distinct from me.id
                and exists (select 1 from public.tickets t where t.id = r->>'ticketId' and public.has_access_to_unit(t.unit_id)))) then
      raise exception '%: historial ajeno', deny using errcode = '42501';
    end if;
    insert into public.ticket_status_history (id, ticket_id, from_status, to_status, changed_by_id, comment, actor_capacity, created_at)
    values (r->>'id', r->>'ticketId', (r->>'from')::public.ticket_status, (r->>'to')::public.ticket_status, r->>'changedById',
            r->>'comment', r->>'actorCapacity', (r->>'createdAt')::timestamptz)
    on conflict (id) do nothing;
  end loop;

  -- Responsables de unidades: superadministrador o encargado de la zona de la unidad
  for r in select * from jsonb_array_elements(coalesce(p->'unitResponsibles', '[]')) loop
    if not (me.role = 'ADMIN' or (me.role = 'ENCARGADO' and public.in_zones(public.zone_of_unit(r->>'unitId'), my_zones))) then
      raise exception '%: responsables fuera de tus zonas', deny using errcode = '42501';
    end if;
    insert into public.unit_responsibles (id, unit_id, user_id, relation, relation_note, can_sign_conformity, created_at, created_by_id)
    values (r->>'id', r->>'unitId', r->>'userId', (r->>'relation')::public.responsible_relation, r->>'relationNote',
            (r->>'canSignConformity')::boolean, (r->>'createdAt')::timestamptz, r->>'createdById')
    on conflict (id) do update set relation = excluded.relation, relation_note = excluded.relation_note, can_sign_conformity = excluded.can_sign_conformity;
  end loop;
  for r in select to_jsonb(x) from jsonb_array_elements_text(coalesce(p->'deleted'->'unitResponsibles', '[]')) x loop
    if not (me.role = 'ADMIN' or (me.role = 'ENCARGADO' and exists (select 1 from public.unit_responsibles ur
            where ur.id = r #>> '{}' and public.in_zones(public.zone_of_unit(ur.unit_id), my_zones)))) then
      raise exception '%: responsables fuera de tus zonas', deny using errcode = '42501';
    end if;
    delete from public.unit_responsibles where id = r #>> '{}';
  end loop;

  return jsonb_build_object('status', 'OK');
end $$;

revoke execute on function public.load_state(), public.sync_entities(jsonb), public.zone_of_project(text), public.zone_of_unit(text),
  public.zone_of_ticket(text), public.in_zones(text, text[]) from public, anon;
grant execute on function public.load_state(), public.sync_entities(jsonb) to authenticated;

-- ---------- Archivos (fotos, videos y documentos PDF) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('postventa', 'postventa', false, 20971520)
on conflict (id) do nothing;

-- Sube cualquier persona del directorio; lee quien subió el archivo o quien puede ver el requerimiento al que pertenece.
create policy postventa_insert on storage.objects for insert to authenticated
with check (bucket_id = 'postventa' and (select (public.current_app_user()).id) is not null
            and (name like 'media/%' or name like 'documentos/%'));
create policy postventa_read on storage.objects for select to authenticated
using (bucket_id = 'postventa' and (
  owner_id = (select auth.uid())::text
  or (name like 'media/%' and exists (select 1 from public.ticket_media m where m.url = 'sb:' || name))
  or (name like 'documentos/%' and exists (select 1 from public.ticket_documents d where 'documentos/' || d.id = name))));
