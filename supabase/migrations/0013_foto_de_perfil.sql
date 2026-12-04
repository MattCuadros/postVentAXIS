-- Foto de perfil: cada persona sube la suya (avatars/<su id de Auth>.jpg en el bucket postventa)
-- y la ven las personas del directorio (encabezado, listas). Solo se guarda la referencia "sb:".
alter table public.users add column avatar_url text;

create policy postventa_avatar_insert on storage.objects for insert to authenticated
with check (bucket_id = 'postventa' and name = 'avatars/' || (select auth.uid())::text || '.jpg'
            and (select (public.current_app_user()).id) is not null);
create policy postventa_avatar_update on storage.objects for update to authenticated
using (bucket_id = 'postventa' and name = 'avatars/' || (select auth.uid())::text || '.jpg')
with check (bucket_id = 'postventa' and name = 'avatars/' || (select auth.uid())::text || '.jpg');
create policy postventa_avatar_read on storage.objects for select to authenticated
using (bucket_id = 'postventa' and name like 'avatars/%' and (select (public.current_app_user()).id) is not null);

-- Guarda (o quita, con null) la referencia de la foto propia.
create function public.update_my_avatar(p_url text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id text;
begin
  if p_url is not null and p_url !~ ('^sb:avatars/' || (select auth.uid())::text || '\.jpg\?v=[0-9]{1,16}$') then
    return jsonb_build_object('status', 'DATOS_INVALIDOS');
  end if;
  update public.users set avatar_url = p_url where auth_user_id = (select auth.uid()) and active returning id into v_id;
  if v_id is null then return jsonb_build_object('status', 'SIN_SESION'); end if;
  return jsonb_build_object('status', 'OK', 'avatarUrl', p_url);
end $$;
revoke execute on function public.update_my_avatar(text) from public, anon;
grant execute on function public.update_my_avatar(text) to authenticated;

create or replace function public.session_profile() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', u.id, 'name', u.name, 'email', u.email, 'phone', u.phone, 'role', u.role, 'active', u.active, 'avatar_url', u.avatar_url,
    'zone_ids', coalesce((select jsonb_agg(z.zone_id order by z.zone_id) from public.user_zones z where z.user_id = u.id), '[]'::jsonb),
    'project_ids', coalesce((select jsonb_agg(p.project_id order by p.project_id) from public.user_projects p where p.user_id = u.id), '[]'::jsonb))
  from public.users u
  where u.auth_user_id = (select auth.uid()) and u.active
$$;

create or replace function public.load_state() returns jsonb
language sql stable security invoker set search_path = public, pg_temp as $$
select jsonb_build_object(
  'zones', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'code', z.code) order by z.id) from zones z), '[]'),
  'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.id) from ticket_categories c), '[]'),
  'users', coalesce((select jsonb_agg(jsonb_build_object(
      'id', u.id, 'name', u.name, 'email', u.email, 'phone', u.phone, 'role', u.role, 'active', u.active, 'avatarUrl', u.avatar_url,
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
