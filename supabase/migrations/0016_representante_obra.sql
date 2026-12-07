-- Representante de la obra (edificio, condominio o comunidad): contacto para coordinar visitas o
-- recibir requerimientos. Tabla aparte para que solo lo vean el superadministrador y el encargado
-- de la zona (los propietarios y el administrador de obra leen `projects`, pero no esta tabla).
create table public.project_representatives (
  project_id text primary key references public.projects(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  role text check (role is null or length(role) <= 80),
  phone text check (phone is null or length(phone) <= 40),
  email text check (email is null or length(email) <= 254),
  updated_at timestamptz not null default now()
);
alter table public.project_representatives enable row level security;
create policy project_representatives_read on public.project_representatives for select to authenticated using (
  (select (public.current_app_user()).role) = 'ADMIN'
  or ((select (public.current_app_user()).role) = 'ENCARGADO' and public.project_in_user_zone(project_id))
);
grant select on public.project_representatives to authenticated;

-- load_state(): cada obra trae `representative` (null si no hay o si la persona no puede verlo).
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.load_state()'::regprocedure) into d;
  n := replace(d,
    $x$'location', jsonb_build_object('lat', p.latitude, 'lng', p.longitude)))$x$,
    $x$'location', jsonb_build_object('lat', p.latitude, 'lng', p.longitude),
      'representative', (select jsonb_build_object('name', r.name, 'role', r.role, 'phone', r.phone, 'email', r.email)
          from project_representatives r where r.project_id = p.id)))$x$);
  if n = d then raise exception 'load_state: no se encontró el punto de inserción'; end if;
  execute n;
end $$;

-- sync_entities(): al guardar una obra (solo superadministrador), guarda o quita su representante.
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.sync_entities(jsonb)'::regprocedure) into d;
  n := replace(d,
    $x$address = excluded.address, commune = excluded.commune, latitude = excluded.latitude, longitude = excluded.longitude;$x$,
    $x$address = excluded.address, commune = excluded.commune, latitude = excluded.latitude, longitude = excluded.longitude;
    if r ? 'representative' then
      if jsonb_typeof(r->'representative') = 'object' and nullif(trim(r->'representative'->>'name'), '') is not null then
        insert into public.project_representatives (project_id, name, role, phone, email, updated_at)
        values (r->>'id', trim(r->'representative'->>'name'), nullif(trim(r->'representative'->>'role'), ''),
                nullif(trim(r->'representative'->>'phone'), ''), nullif(lower(trim(r->'representative'->>'email')), ''), now())
        on conflict (project_id) do update set name = excluded.name, role = excluded.role, phone = excluded.phone,
          email = excluded.email, updated_at = now();
      else
        delete from public.project_representatives where project_id = r->>'id';
      end if;
    end if;$x$);
  if n = d then raise exception 'sync_entities: no se encontró el punto de inserción'; end if;
  execute n;
end $$;
