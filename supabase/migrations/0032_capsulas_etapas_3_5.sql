-- Cápsulas de Sixa de las etapas 3, 4 y 5 (2026-12-21).
--
-- Etapa 3: Propietario o administrador del recinto / comité (PROPIETARIO).
-- Etapa 4: Gerente, solo lectura de todas las zonas (GERENTE).
-- Etapa 5: Encargado de postventa, que en la plataforma es el perfil Supervisor (SUPERVISOR).
--
-- Cada etapa la ve solo su perfil: así el avance del Onboarding de cada persona cuenta solo sus
-- cápsulas, y el del Coordinador y el Jefe PostVenta no cambia. Las políticas de 0029 ya filtran
-- tabla y archivos por perfil, así que basta con agregar las filas. Los videos y portadas se suben
-- al bucket "capsulas" en etapa3/, etapa4/ y etapa5/ con los mismos nombres que aquí.

insert into public.training_capsules (id, stage, position, title, roles, video_path, poster_path, duration_seconds) values
  ('3-01', 3, 1, 'Ingresar y tu inicio', array['PROPIETARIO']::public.app_role[], 'etapa3/3-01.mp4', 'etapa3/3-01.jpg', 96),
  ('3-02', 3, 2, 'Ingresar un requerimiento', array['PROPIETARIO']::public.app_role[], 'etapa3/3-02.mp4', 'etapa3/3-02.jpg', 97),
  ('3-03', 3, 3, 'Seguir un requerimiento', array['PROPIETARIO']::public.app_role[], 'etapa3/3-03.mp4', 'etapa3/3-03.jpg', 63),
  ('3-04', 3, 4, 'Dar la conformidad', array['PROPIETARIO']::public.app_role[], 'etapa3/3-04.mp4', 'etapa3/3-04.jpg', 67),
  ('3-05', 3, 5, 'Ayuda y tu perfil', array['PROPIETARIO']::public.app_role[], 'etapa3/3-05.mp4', 'etapa3/3-05.jpg', 89),
  ('4-01', 4, 1, 'Estadísticas por zona', array['GERENTE']::public.app_role[], 'etapa4/4-01.mp4', 'etapa4/4-01.jpg', 93),
  ('4-02', 4, 2, 'Indicadores generales', array['GERENTE']::public.app_role[], 'etapa4/4-02.mp4', 'etapa4/4-02.jpg', 74),
  ('4-03', 4, 3, 'Indicadores de obra', array['GERENTE']::public.app_role[], 'etapa4/4-03.mp4', 'etapa4/4-03.jpg', 81),
  ('4-04', 4, 4, 'Revisar requerimientos', array['GERENTE']::public.app_role[], 'etapa4/4-04.mp4', 'etapa4/4-04.jpg', 98),
  ('5-01', 5, 1, 'Ingreso y tu inicio', array['SUPERVISOR']::public.app_role[], 'etapa5/5-01.mp4', 'etapa5/5-01.jpg', 91),
  ('5-02', 5, 2, 'La bandeja de requerimientos', array['SUPERVISOR']::public.app_role[], 'etapa5/5-02.mp4', 'etapa5/5-02.jpg', 88),
  ('5-03', 5, 3, 'Revisión y visita inspectiva', array['SUPERVISOR']::public.app_role[], 'etapa5/5-03.mp4', 'etapa5/5-03.jpg', 104),
  ('5-04', 5, 4, 'Del equipo a la recepción', array['SUPERVISOR']::public.app_role[], 'etapa5/5-04.mp4', 'etapa5/5-04.jpg', 106),
  ('5-05', 5, 5, 'Ingresar un requerimiento a mano', array['SUPERVISOR']::public.app_role[], 'etapa5/5-05.mp4', 'etapa5/5-05.jpg', 84),
  ('5-06', 5, 6, 'Cargar un documento', array['SUPERVISOR']::public.app_role[], 'etapa5/5-06.mp4', 'etapa5/5-06.jpg', 109),
  ('5-07', 5, 7, 'Calendario y equipos de trabajo', array['SUPERVISOR']::public.app_role[], 'etapa5/5-07.mp4', 'etapa5/5-07.jpg', 84),
  ('5-08', 5, 8, 'Ayuda y qué pedirle al Jefe PostVenta', array['SUPERVISOR']::public.app_role[], 'etapa5/5-08.mp4', 'etapa5/5-08.jpg', 84)
on conflict (id) do update set stage = excluded.stage, position = excluded.position, title = excluded.title,
  roles = excluded.roles, video_path = excluded.video_path, poster_path = excluded.poster_path, duration_seconds = excluded.duration_seconds;
