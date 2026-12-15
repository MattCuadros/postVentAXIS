-- Bodegas como unidad propia (2026-12-14): número o código (B-001, 001), piso 1 o subterráneo
-- y torre opcional. Las reglas de qué obra admite bodegas viven en src/lib/project-types.ts.
alter type public.unit_type add value if not exists 'BODEGA';
