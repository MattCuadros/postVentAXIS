-- Cápsulas de capacitación grabadas con Sixa (videos de 1 a 2 minutos).
--
-- Los videos viven en un bucket privado propio ("capsulas"); la tabla guarda solo la ficha de cada
-- cápsula (etapa, orden, título, perfiles que la ven y rutas del video y su portada). La app pide una
-- URL temporal del video recién cuando la persona aprieta reproducir.
--
-- Por ahora: el Jefe PostVenta (ENCARGADO) ve la etapa 1 y el Coordinador (ADMIN) las etapas 1 y 2.
-- Ningún otro perfil lee la tabla ni los archivos.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('capsulas', 'capsulas', false, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do nothing;

create table if not exists public.training_capsules (
  id text primary key,
  stage smallint not null check (stage > 0),
  position smallint not null check (position > 0),
  title text not null check (length(trim(title)) > 0),
  roles public.app_role[] not null,
  video_path text not null,
  poster_path text,
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (stage, position)
);

alter table public.training_capsules enable row level security;

-- Solo lectura desde la app: las cápsulas se cargan con migraciones o desde el panel de Supabase.
revoke all on public.training_capsules from anon;
grant select on public.training_capsules to authenticated;

drop policy if exists training_capsules_read on public.training_capsules;
create policy training_capsules_read on public.training_capsules
for select to authenticated
using (active and (select (public.current_app_user()).role) = any (roles));

-- Un archivo del bucket se puede leer solo si pertenece a una cápsula que esa persona puede ver.
drop policy if exists capsulas_read on storage.objects;
create policy capsulas_read on storage.objects
for select to authenticated
using (
  bucket_id = 'capsulas'
  and exists (
    select 1 from public.training_capsules c
    where c.active
      and (select (public.current_app_user()).role) = any (c.roles)
      and (c.video_path = storage.objects.name or c.poster_path = storage.objects.name)
  )
);

insert into public.training_capsules (id, stage, position, title, roles, video_path, poster_path, duration_seconds) values
  ('1-01', 1, 1, 'Ingreso y pantalla de inicio', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-01.mp4', 'etapa1/1-01.jpg', 78),
  ('1-02', 1, 2, 'La bandeja de requerimientos', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-02.mp4', 'etapa1/1-02.jpg', 83),
  ('1-03', 1, 3, 'Revisión y visita inspectiva', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-03.mp4', 'etapa1/1-03.jpg', 110),
  ('1-04', 1, 4, 'Equipo, programación y ejecución', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-04.mp4', 'etapa1/1-04.jpg', 106),
  ('1-05', 1, 5, 'Recepción y conformidad', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-05.mp4', 'etapa1/1-05.jpg', 98),
  ('1-06', 1, 6, 'Ingresar un requerimiento a mano', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-06.mp4', 'etapa1/1-06.jpg', 86),
  ('1-07', 1, 7, 'Cargar un documento', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-07.mp4', 'etapa1/1-07.jpg', 113),
  ('1-08', 1, 8, 'Responsables y espacios comunes', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-08.mp4', 'etapa1/1-08.jpg', 105),
  ('1-09', 1, 9, 'Tu calendario', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-09.mp4', 'etapa1/1-09.jpg', 72),
  ('1-10', 1, 10, 'Estadísticas e informes', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-10.mp4', 'etapa1/1-10.jpg', 88),
  ('1-11', 1, 11, 'Solicitudes de acceso', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-11.mp4', 'etapa1/1-11.jpg', 64),
  ('1-12', 1, 12, 'Obras, unidades, equipos y cierre', array['ENCARGADO','ADMIN']::public.app_role[], 'etapa1/1-12.mp4', 'etapa1/1-12.jpg', 99),
  ('2-01', 2, 1, 'Tu menú y «Ver como»', array['ADMIN']::public.app_role[], 'etapa2/2-01.mp4', 'etapa2/2-01.jpg', 78),
  ('2-02', 2, 2, 'Usuarios', array['ADMIN']::public.app_role[], 'etapa2/2-02.mp4', 'etapa2/2-02.jpg', 85),
  ('2-03', 2, 3, 'Solicitudes de acceso', array['ADMIN']::public.app_role[], 'etapa2/2-03.mp4', 'etapa2/2-03.jpg', 58),
  ('2-04', 2, 4, 'Obra desde plantilla', array['ADMIN']::public.app_role[], 'etapa2/2-04.mp4', 'etapa2/2-04.jpg', 72),
  ('2-05', 2, 5, 'Validar obras', array['ADMIN']::public.app_role[], 'etapa2/2-05.mp4', 'etapa2/2-05.jpg', 68),
  ('2-06', 2, 6, 'Fechas y representante', array['ADMIN']::public.app_role[], 'etapa2/2-06.mp4', 'etapa2/2-06.jpg', 77),
  ('2-07', 2, 7, 'Conformidad fuera de la app', array['ADMIN']::public.app_role[], 'etapa2/2-07.mp4', 'etapa2/2-07.jpg', 63),
  ('2-08', 2, 8, 'Revisar el cierre de obra', array['ADMIN']::public.app_role[], 'etapa2/2-08.mp4', 'etapa2/2-08.jpg', 80),
  ('2-09', 2, 9, 'Indicadores y estadísticas', array['ADMIN']::public.app_role[], 'etapa2/2-09.mp4', 'etapa2/2-09.jpg', 72),
  ('2-10', 2, 10, 'Datos de ejemplo y reales', array['ADMIN']::public.app_role[], 'etapa2/2-10.mp4', 'etapa2/2-10.jpg', 59)
on conflict (id) do update set stage = excluded.stage, position = excluded.position, title = excluded.title,
  roles = excluded.roles, video_path = excluded.video_path, poster_path = excluded.poster_path, duration_seconds = excluded.duration_seconds;
