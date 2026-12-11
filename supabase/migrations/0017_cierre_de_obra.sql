-- Cierre de obra: checklist de documentos de calidad que Postventa necesita conocer de cada obra.
-- El administrador de obra los carga para sus obras; el encargado de la zona y el superadministrador
-- los consultan; el superadministrador los aprueba u observa. Los archivos van al bucket privado
-- "postventa" en cierre/<obra>/<id>.

create table public.closing_items (
  id text primary key,
  label text not null check (length(trim(label)) between 2 and 120),
  description text check (description is null or length(description) <= 400),
  sort int not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.closing_items (id, label, description, sort) values
  ('evaluacion-subcontratos', 'Evaluación final de subcontratistas', 'Formulario AXIS-SGC firmado por el administrador de obra, uno por subcontrato.', 10),
  ('registro-subcontratos', 'Registro de subcontratos', 'Planilla formato Axis con razón social, RUT, contacto, especialidad y evaluación de cada subcontrato.', 20),
  ('planos-as-built', 'Planos as-built', 'Planos de arquitectura, estructura e instalaciones tal como quedaron construidos.', 30),
  ('manual-uso', 'Manual de uso y mantención', 'Manual entregado a propietarios o administración (uso, cuidados y mantenciones).', 40),
  ('garantias-equipos', 'Garantías y certificados de equipos y materiales', 'Garantías de proveedores, certificados de equipos (calefón, bombas, ascensores, etc.) y fichas técnicas.', 50),
  ('recepcion-municipal', 'Certificado de recepción final municipal', 'Certificado de recepción definitiva de obras de edificación (DOM).', 60),
  ('protocolos-calidad', 'Protocolos y ensayos de calidad', 'Protocolos de inspección, pruebas de instalaciones y ensayos de laboratorio.', 70),
  ('actas-entrega', 'Actas de entrega', 'Actas de entrega a propietarios o administración, con observaciones.', 80);

create table public.closing_documents (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  item_id text not null references public.closing_items(id),
  file_path text not null,
  file_name text not null check (length(file_name) between 1 and 200),
  size bigint not null check (size between 0 and 52428800),
  uploaded_by_id text not null references public.users(id),
  uploaded_at timestamptz not null default now(),
  status text not null default 'CARGADO' check (status in ('CARGADO', 'APROBADO', 'OBSERVADO')),
  review_comment text check (review_comment is null or length(review_comment) <= 500),
  reviewed_by_id text references public.users(id),
  reviewed_at timestamptz
);
create index closing_documents_project on public.closing_documents (project_id);

create table public.closing_not_applicable (
  project_id text not null references public.projects(id) on delete cascade,
  item_id text not null references public.closing_items(id),
  reason text not null check (length(trim(reason)) between 3 and 300),
  marked_by_id text not null references public.users(id),
  marked_at timestamptz not null default now(),
  primary key (project_id, item_id)
);

-- Quién ve y quién carga los documentos de cierre de una obra.
create function public.can_view_closing(p_project text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case (select (public.current_app_user()).role)
    when 'ADMIN' then true
    when 'ENCARGADO' then public.project_in_user_zone(p_project)
    when 'ADMIN_OBRA' then p_project in (select public.projects_of_user())
    else false end
$$;
create function public.can_upload_closing(p_project text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case (select (public.current_app_user()).role)
    when 'ADMIN' then true
    when 'ADMIN_OBRA' then p_project in (select public.projects_of_user())
    else false end
$$;
revoke execute on function public.can_view_closing(text), public.can_upload_closing(text) from public, anon;
grant execute on function public.can_view_closing(text), public.can_upload_closing(text) to authenticated;

alter table public.closing_items enable row level security;
alter table public.closing_documents enable row level security;
alter table public.closing_not_applicable enable row level security;
create policy closing_items_read on public.closing_items for select to authenticated
  using ((select (public.current_app_user()).role) in ('ADMIN', 'ENCARGADO', 'ADMIN_OBRA'));
create policy closing_documents_read on public.closing_documents for select to authenticated using (public.can_view_closing(project_id));
create policy closing_na_read on public.closing_not_applicable for select to authenticated using (public.can_view_closing(project_id));
grant select on public.closing_items, public.closing_documents, public.closing_not_applicable to authenticated;

-- Escrituras solo por funciones que validan el perfil.
create function public.closing_add_document(p_id text, p_project text, p_item text, p_path text, p_name text, p_size bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.users := public.current_app_user();
begin
  if me.id is null or not public.can_upload_closing(p_project) then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if not exists (select 1 from public.closing_items where id = p_item and active) then return jsonb_build_object('status', 'ITEM_INVALIDO'); end if;
  if p_path is distinct from ('cierre/' || p_project || '/' || p_id) then return jsonb_build_object('status', 'RUTA_INVALIDA'); end if;
  insert into public.closing_documents (id, project_id, item_id, file_path, file_name, size, uploaded_by_id)
  values (p_id, p_project, p_item, p_path, left(trim(p_name), 200), p_size, me.id);
  delete from public.closing_not_applicable where project_id = p_project and item_id = p_item;
  return jsonb_build_object('status', 'OK');
end $$;

create function public.closing_review_document(p_id text, p_status text, p_comment text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.users := public.current_app_user();
begin
  if me.id is null or me.role <> 'ADMIN' then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if p_status not in ('APROBADO', 'OBSERVADO', 'CARGADO') then return jsonb_build_object('status', 'DATOS_INVALIDOS'); end if;
  if p_status = 'OBSERVADO' and length(trim(coalesce(p_comment, ''))) < 5 then return jsonb_build_object('status', 'FALTA_COMENTARIO'); end if;
  update public.closing_documents
     set status = p_status, review_comment = nullif(trim(coalesce(p_comment, '')), ''),
         reviewed_by_id = case when p_status = 'CARGADO' then null else me.id end,
         reviewed_at = case when p_status = 'CARGADO' then null else now() end
   where id = p_id;
  if not found then return jsonb_build_object('status', 'NO_EXISTE'); end if;
  return jsonb_build_object('status', 'OK');
end $$;

create function public.closing_delete_document(p_id text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.users := public.current_app_user(); doc public.closing_documents;
begin
  select * into doc from public.closing_documents where id = p_id;
  if doc.id is null then return jsonb_build_object('status', 'NO_EXISTE'); end if;
  if me.id is null or not public.can_upload_closing(doc.project_id)
     or (me.role <> 'ADMIN' and doc.status = 'APROBADO') then
    return jsonb_build_object('status', 'SIN_PERMISO');
  end if;
  delete from public.closing_documents where id = p_id;
  return jsonb_build_object('status', 'OK', 'path', doc.file_path);
end $$;

create function public.closing_set_not_applicable(p_project text, p_item text, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.users := public.current_app_user();
begin
  if me.id is null or not public.can_upload_closing(p_project) then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if p_reason is null then
    delete from public.closing_not_applicable where project_id = p_project and item_id = p_item;
  else
    if length(trim(p_reason)) < 3 then return jsonb_build_object('status', 'FALTA_MOTIVO'); end if;
    insert into public.closing_not_applicable (project_id, item_id, reason, marked_by_id)
    values (p_project, p_item, trim(p_reason), me.id)
    on conflict (project_id, item_id) do update set reason = excluded.reason, marked_by_id = excluded.marked_by_id, marked_at = now();
  end if;
  return jsonb_build_object('status', 'OK');
end $$;

create function public.closing_save_item(p_id text, p_label text, p_description text, p_active boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.users := public.current_app_user();
begin
  if me.id is null or me.role <> 'ADMIN' then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if p_id !~ '^[a-z0-9-]{3,60}$' or length(trim(coalesce(p_label, ''))) < 2 then return jsonb_build_object('status', 'DATOS_INVALIDOS'); end if;
  insert into public.closing_items (id, label, description, sort, active)
  values (p_id, trim(p_label), nullif(trim(coalesce(p_description, '')), ''), coalesce((select max(sort) + 10 from public.closing_items), 10), coalesce(p_active, true))
  on conflict (id) do update set label = excluded.label, description = excluded.description, active = excluded.active;
  return jsonb_build_object('status', 'OK');
end $$;

revoke execute on function public.closing_add_document(text, text, text, text, text, bigint), public.closing_review_document(text, text, text),
  public.closing_delete_document(text), public.closing_set_not_applicable(text, text, text), public.closing_save_item(text, text, text, boolean) from public, anon;
grant execute on function public.closing_add_document(text, text, text, text, text, bigint), public.closing_review_document(text, text, text),
  public.closing_delete_document(text), public.closing_set_not_applicable(text, text, text), public.closing_save_item(text, text, text, boolean) to authenticated;

-- Archivos de cierre: cierre/<obra>/<id>.
create policy postventa_cierre_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'postventa' and name like 'cierre/%' and public.can_upload_closing(split_part(name, '/', 2)));
create policy postventa_cierre_read on storage.objects for select to authenticated
  using (bucket_id = 'postventa' and name like 'cierre/%' and public.can_view_closing(split_part(name, '/', 2)));
create policy postventa_cierre_delete on storage.objects for delete to authenticated
  using (bucket_id = 'postventa' and name like 'cierre/%' and public.can_upload_closing(split_part(name, '/', 2)));

-- Subcontratos: datos del registro de cierre en los equipos de trabajo.
alter table public.work_crews
  add column rut text check (rut is null or length(rut) <= 20),
  add column specialty text check (specialty is null or length(specialty) <= 120),
  add column email text check (email is null or length(email) <= 254),
  add column eval_date date,
  add column eval_grade numeric(2, 1) check (eval_grade is null or eval_grade between 1 and 7),
  add column eval_category text check (eval_category is null or eval_category in ('A', 'B', 'C', 'D')),
  add column eval_recommended boolean;

do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.load_state()'::regprocedure) into d;
  n := replace(d, $x$'contactName', w.contact_name, 'phone', w.phone,$x$,
    $x$'contactName', w.contact_name, 'phone', w.phone, 'rut', w.rut, 'specialty', w.specialty, 'email', w.email,
      'evaluation', case when w.eval_grade is null and w.eval_category is null then null else jsonb_build_object(
        'date', w.eval_date::text, 'grade', w.eval_grade, 'category', w.eval_category, 'recommended', w.eval_recommended) end,$x$);
  if n = d then raise exception 'load_state: no se encontró el punto de inserción (equipos)'; end if;
  execute n;

  select pg_get_functiondef('public.sync_entities(jsonb)'::regprocedure) into d;
  n := replace(d, $x$insert into public.work_crews (id, name, type, contact_name, phone, zone_id)$x$,
    $x$insert into public.work_crews (id, name, type, contact_name, phone, zone_id, rut, specialty, email, eval_date, eval_grade, eval_category, eval_recommended)$x$);
  n := replace(n, $x$r->>'contactName', r->>'phone', r->>'zoneId')$x$,
    $x$r->>'contactName', r->>'phone', r->>'zoneId', nullif(trim(r->>'rut'), ''), nullif(trim(r->>'specialty'), ''),
            nullif(lower(trim(r->>'email')), ''), (r->'evaluation'->>'date')::date, (r->'evaluation'->>'grade')::numeric,
            nullif(r->'evaluation'->>'category', ''), (r->'evaluation'->>'recommended')::boolean)$x$);
  n := replace(n, $x$phone = excluded.phone, zone_id = excluded.zone_id;$x$,
    $x$phone = excluded.phone, zone_id = excluded.zone_id, rut = excluded.rut, specialty = excluded.specialty,
      email = excluded.email, eval_date = excluded.eval_date, eval_grade = excluded.eval_grade,
      eval_category = excluded.eval_category, eval_recommended = excluded.eval_recommended;$x$);
  if position('eval_recommended = excluded.eval_recommended' in n) = 0 or position('nullif(trim(r->>''rut'')' in n) = 0 then
    raise exception 'sync_entities: no se encontraron los puntos de inserción (equipos)';
  end if;
  execute n;
end $$;
