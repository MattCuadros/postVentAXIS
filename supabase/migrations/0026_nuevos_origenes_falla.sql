-- Nuevos orígenes de falla (2026-12-14, a pedido de Matías). Mismos ids que src/mocks/data.ts.
insert into public.ticket_categories (id, name) values
 ('c-electrico','Sistema Eléctrico'),
 ('c-extraccion-clima','Sistema Extracción y Clima'),
 ('c-cielo-falso','Cielo Falso'),
 ('c-estructuras-metalicas','Estructuras Metálicas'),
 ('c-cubiertas-cocina','Cubiertas de Cocina'),
 ('c-muebles-cocina','Muebles de Cocina'),
 ('c-muebles-closet','Muebles de Closet'),
 ('c-muebles-bano','Muebles de Baño'),
 ('c-artefactos-electricos','Artefactos Eléctricos'),
 ('c-artefactos-sanitarios','Artefactos Sanitarios'),
 ('c-accesorios-bano-cocina','Accesorios de Baño/Cocina'),
 ('c-veredas-decorativos','Veredas/Elementos Decorativos'),
 ('c-mobiliario-urbano','Mobiliario Urbano')
on conflict (id) do update set name = excluded.name;
