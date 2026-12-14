-- 0022: tipos de obra «Habitacional mixto» y «Otro», y dirección propia por unidad.
--
-- Habitacional mixto: conjunto con casas (cada una con su dirección y número municipal),
-- edificios (bloque y departamento) y locales comerciales que se gestionan por separado.
-- Otro: obra que no calza en los demás tipos; admite cualquier tipo de unidad o recinto.
-- La regla de qué unidades admite cada tipo vive en el cliente (src/lib/project-types.ts),
-- igual que para los tipos existentes.

alter type public.project_type add value if not exists 'HABITACIONAL_MIXTO';
alter type public.project_type add value if not exists 'OTRO';

-- Dirección propia de la unidad (casas y locales con número municipal). Opcional.
alter table public.units add column if not exists address text;
alter table public.units drop constraint if exists units_address_largo;
alter table public.units add constraint units_address_largo check (address is null or char_length(address) <= 200);

-- load_state: devuelve la dirección de cada unidad.
do $$
declare
  def text := pg_get_functiondef('public.load_state()'::regprocedure);
  marker text := '''deliveryDate'', u.delivery_date::text)) from units u)';
begin
  if position(marker in def) = 0 then raise exception 'load_state: no se encontró el punto a modificar'; end if;
  def := replace(def, marker, '''deliveryDate'', u.delivery_date::text, ''address'', u.address)) from units u)');
  execute def;
end $$;

-- sync_entities: guarda la dirección de cada unidad.
do $$
declare
  def text := pg_get_functiondef('public.sync_entities(jsonb)'::regprocedure);
  m1 text := 'insert into public.units (id, project_id, type, tower, floor, number, owner_id, provisional_delivery_date, municipal_reception_date, delivery_date)';
  m2 text := '(r->>''provisionalDeliveryDate'')::date, (r->>''municipalReceptionDate'')::date, (r->>''deliveryDate'')::date)';
  m3 text := 'municipal_reception_date = excluded.municipal_reception_date, delivery_date = excluded.delivery_date;';
begin
  if position(m1 in def) = 0 or position(m2 in def) = 0 or position(m3 in def) = 0 then
    raise exception 'sync_entities: no se encontró el punto a modificar';
  end if;
  def := replace(def, m1, 'insert into public.units (id, project_id, type, tower, floor, number, owner_id, provisional_delivery_date, municipal_reception_date, delivery_date, address)');
  def := replace(def, m2, '(r->>''provisionalDeliveryDate'')::date, (r->>''municipalReceptionDate'')::date, (r->>''deliveryDate'')::date, nullif(btrim(r->>''address''), ''''))');
  def := replace(def, m3, 'municipal_reception_date = excluded.municipal_reception_date, delivery_date = excluded.delivery_date, address = excluded.address;');
  execute def;
end $$;
