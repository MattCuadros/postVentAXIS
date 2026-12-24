-- Cápsulas de Sixa de la etapa 6 (2026-12-24): Administrador de obra (ADMIN_OBRA).
--
-- La etapa la ve solo su perfil, igual que las etapas 3 a 5: el avance del Onboarding de cada
-- persona cuenta solo sus cápsulas. Las políticas de 0029 ya filtran tabla y archivos por perfil,
-- así que basta con agregar las filas. Los videos y portadas se suben al bucket "capsulas" en
-- etapa6/ con los mismos nombres que aquí.

insert into public.training_capsules (id, stage, position, title, roles, video_path, poster_path, duration_seconds) values
  ('6-01', 6, 1, 'Ingreso y tu inicio', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-01.mp4', 'etapa6/6-01.jpg', 89),
  ('6-02', 6, 2, 'Indicadores de tu obra', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-02.mp4', 'etapa6/6-02.jpg', 71),
  ('6-03', 6, 3, 'Fallas repetidas y equipos', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-03.mp4', 'etapa6/6-03.jpg', 81),
  ('6-04', 6, 4, 'Tu checklist de cierre', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-04.mp4', 'etapa6/6-04.jpg', 80),
  ('6-05', 6, 5, 'Entregar un documento', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-05.mp4', 'etapa6/6-05.jpg', 93),
  ('6-06', 6, 6, 'Corregir un documento observado', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-06.mp4', 'etapa6/6-06.jpg', 75),
  ('6-07', 6, 7, 'Subcontratos y ayuda', array['ADMIN_OBRA']::public.app_role[], 'etapa6/6-07.mp4', 'etapa6/6-07.jpg', 102)
on conflict (id) do update set stage = excluded.stage, position = excluded.position, title = excluded.title,
  roles = excluded.roles, video_path = excluded.video_path, poster_path = excluded.poster_path, duration_seconds = excluded.duration_seconds;
