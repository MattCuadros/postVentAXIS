-- Requerimientos mal ingresados: el Coordinador los elimina del registro (escribiendo el correlativo
-- y un motivo) y puede restaurarlos. No se borran: dejan de leerse para todos los perfiles (RLS), así
-- que no suman en indicadores ni estadísticas, y solo aparecen en la lista «Mal ingresados».

alter table public.tickets add column if not exists discarded_at timestamptz;

-- Registro de cada eliminación y restauración (quién, cuándo y por qué).
create table if not exists public.ticket_discards (
  id bigint generated always as identity primary key,
  ticket_id text not null references public.tickets (id) on delete cascade,
  reason text not null,
  discarded_by_id text not null references public.users (id),
  discarded_at timestamptz not null default now(),
  restored_by_id text references public.users (id),
  restored_at timestamptz
);
create unique index if not exists ticket_discards_vigente on public.ticket_discards (ticket_id) where restored_at is null;
alter table public.ticket_discards enable row level security;
-- Sin políticas: se lee y escribe solo con las funciones de abajo.
revoke all on public.ticket_discards from anon, authenticated;

-- Fotos, documentos e historial cuelgan de tickets: quedan ocultos por la misma política.
alter policy tickets_read on public.tickets using (
  discarded_at is null and (
    (select (public.current_app_user()).role) = any (array['ADMIN'::public.app_role, 'GERENTE'::public.app_role])
    or ((select (public.current_app_user()).role) = any (array['ENCARGADO'::public.app_role, 'SUPERVISOR'::public.app_role])
        and unit_id in (select public.my_zone_unit_ids()))
    or ((select (public.current_app_user()).role) = 'PROPIETARIO'::public.app_role and unit_id in (select public.my_accessible_unit_ids()))
    or ((select (public.current_app_user()).role) = 'ADMIN_OBRA'::public.app_role and unit_id in (select public.my_project_unit_ids()))
  )
);

-- Correlativo: el navegador propone el siguiente según lo que ve, pero no ve los eliminados (ni, un
-- propietario, los de otras unidades). Si el propuesto ya existe, se asigna el siguiente libre.
create or replace function public.ensure_free_folio() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  parts text[];
  last_number int;
begin
  -- Un «insert … on conflict (id)» de un requerimiento existente también pasa por aquí.
  if exists (select 1 from public.tickets where id = new.id) then return new; end if;
  parts := regexp_match(new.folio, '^(.+)-(\d+)-([^-]+)$');
  if parts is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('folio:' || parts[1] || ':' || parts[3]));
  if exists (select 1 from public.tickets where folio = new.folio) then
    select max((regexp_match(folio, '-(\d+)-[^-]+$'))[1]::int) into last_number from public.tickets
    where left(folio, length(parts[1]) + 1) = parts[1] || '-'
      and substr(folio, length(parts[1]) + 2) ~ ('^\d+-' || parts[3] || '$');
    new.folio := parts[1] || '-' || lpad((last_number + 1)::text, greatest(4, length((last_number + 1)::text)), '0') || '-' || parts[3];
  end if;
  return new;
end $$;
revoke execute on function public.ensure_free_folio() from public, anon, authenticated;
drop trigger if exists tickets_free_folio on public.tickets;
create trigger tickets_free_folio before insert on public.tickets for each row execute function public.ensure_free_folio();

-- Una pestaña abierta antes de la eliminación no puede seguir avanzando el requerimiento.
create or replace function public.block_discarded_ticket() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.discarded_at is not null and new.discarded_at is not null then
    raise exception 'SIN_PERMISO: requerimiento eliminado por mal ingreso' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.block_discarded_ticket() from public, anon, authenticated;
drop trigger if exists tickets_block_discarded on public.tickets;
create trigger tickets_block_discarded before update on public.tickets for each row execute function public.block_discarded_ticket();

create or replace function public.discard_ticket(p_ticket text, p_folio text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
  t public.tickets;
begin
  if me.id is null or me.role <> 'ADMIN' then
    raise exception 'SIN_PERMISO: solo el Coordinador elimina requerimientos' using errcode = '42501';
  end if;
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or t.discarded_at is not null then return jsonb_build_object('status', 'NO_ENCONTRADO'); end if;
  if upper(btrim(coalesce(p_folio, ''))) <> upper(t.folio) then return jsonb_build_object('status', 'FOLIO_DISTINTO'); end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then return jsonb_build_object('status', 'SIN_MOTIVO'); end if;
  update public.tickets set discarded_at = now() where id = t.id;
  insert into public.ticket_discards (ticket_id, reason, discarded_by_id) values (t.id, left(btrim(p_reason), 500), me.id);
  return jsonb_build_object('status', 'OK');
end $$;

create or replace function public.restore_ticket(p_ticket text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
begin
  if me.id is null or me.role <> 'ADMIN' then
    raise exception 'SIN_PERMISO: solo el Coordinador restaura requerimientos' using errcode = '42501';
  end if;
  update public.tickets set discarded_at = null where id = p_ticket and discarded_at is not null;
  if not found then return jsonb_build_object('status', 'NO_ENCONTRADO'); end if;
  update public.ticket_discards set restored_at = now(), restored_by_id = me.id where ticket_id = p_ticket and restored_at is null;
  return jsonb_build_object('status', 'OK');
end $$;

create or replace function public.discarded_tickets() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
begin
  if me.id is null or me.role <> 'ADMIN' then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'folio', t.folio, 'unitId', t.unit_id, 'categoryId', t.category_id, 'description', t.description, 'createdAt', iso(t.created_at),
      'discarded', jsonb_build_object('reason', d.reason, 'byId', d.discarded_by_id, 'at', iso(d.discarded_at))) order by d.discarded_at desc)
    from public.tickets t join public.ticket_discards d on d.ticket_id = t.id and d.restored_at is null
    where t.discarded_at is not null), '[]'::jsonb);
end $$;

revoke execute on function public.discard_ticket(text, text, text), public.restore_ticket(text), public.discarded_tickets() from public, anon;
grant execute on function public.discard_ticket(text, text, text), public.restore_ticket(text), public.discarded_tickets() to authenticated;
