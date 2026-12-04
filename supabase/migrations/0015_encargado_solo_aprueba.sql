-- El encargado zonal puede dar de alta a quien solicitó acceso (como propietario), pero rechazar una
-- solicitud queda solo para el superadministrador.
create or replace function public.resolve_access_request(p_email text, p_status text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
  v_row public.access_requests;
begin
  if me.id is null or me.role not in ('ADMIN', 'ENCARGADO') then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if p_status not in ('APROBADA', 'RECHAZADA') then return jsonb_build_object('status', 'DATOS_INVALIDOS'); end if;
  if p_status = 'RECHAZADA' and me.role <> 'ADMIN' then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if p_status = 'APROBADA' and not exists (select 1 from public.users u where lower(u.email) = lower(p_email) and u.active) then
    return jsonb_build_object('status', 'NO_REGISTRADO');
  end if;
  update public.access_requests set status = p_status, resolved_at = now(), resolved_by_id = me.id
  where lower(email) = lower(p_email) and status = 'PENDIENTE'
  returning * into v_row;
  if v_row.id is null then return jsonb_build_object('status', 'SIN_SOLICITUD'); end if;
  return jsonb_build_object('status', 'OK', 'email', v_row.email, 'name', v_row.name);
end $$;
revoke execute on function public.resolve_access_request(text, text) from public, anon;
grant execute on function public.resolve_access_request(text, text) to authenticated;
