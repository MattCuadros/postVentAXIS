-- Fase 2: además de Google, cuentas con correo y contraseña (Supabase Auth). Una cuenta de correo
-- cuenta como verificada cuando Supabase confirmó el correo (código o enlace): email_confirmed_at.
-- El encargado zonal también ve las solicitudes y puede dar de alta (solo como propietario: lo
-- impone sync_entities).

-- Correo y nombre verificados de la sesión actual: Google con correo verificado, o cuenta de correo
-- y contraseña con el correo confirmado. Null si no hay una identidad verificada.
create function public.verified_identity() returns table (email text, name text, provider text)
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(i.identity_data->>'email'),
         coalesce(i.identity_data->>'full_name', i.identity_data->>'name', u.raw_user_meta_data->>'full_name'),
         i.provider
  from auth.identities i join auth.users u on u.id = i.user_id
  where i.user_id = (select auth.uid())
    and ((i.provider = 'google' and coalesce((i.identity_data->>'email_verified')::boolean, false))
      or (i.provider = 'email' and u.email_confirmed_at is not null))
  order by case i.provider when 'google' then 0 else 1 end
  limit 1
$$;
revoke execute on function public.verified_identity() from public, anon;

create or replace function public.link_google_user() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_user public.users;
begin
  if v_uid is null then return jsonb_build_object('status', 'SIN_GOOGLE'); end if;
  select email into v_email from public.verified_identity();
  if v_email is null then return jsonb_build_object('status', 'SIN_GOOGLE'); end if;

  select u.* into v_user from public.users u where lower(u.email) = v_email;
  if not found then return jsonb_build_object('status', 'NO_REGISTRADO'); end if;
  if not v_user.active then return jsonb_build_object('status', 'INACTIVO'); end if;

  if v_user.auth_user_id is distinct from v_uid then
    update public.users set auth_user_id = null where auth_user_id = v_uid;
    update public.users set auth_user_id = v_uid where id = v_user.id;
  end if;
  return jsonb_build_object('status', 'OK', 'id', v_user.id, 'role', v_user.role);
end $$;

create or replace function public.request_access(p_phone text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_name text;
  v_provider text;
  v_row public.access_requests;
  v_notify boolean;
begin
  select email, name, provider into v_email, v_name, v_provider from public.verified_identity();
  if v_email is null then return jsonb_build_object('status', 'SIN_GOOGLE'); end if;
  if exists (select 1 from public.users u where lower(u.email) = v_email) then
    return jsonb_build_object('status', 'YA_REGISTRADO');
  end if;

  if p_phone is null then
    select * into v_row from public.access_requests where auth_user_id = v_uid;
    return jsonb_build_object('status', coalesce(v_row.status, 'NUEVA'), 'email', v_email, 'name', v_name,
      'phone', v_row.phone, 'verified', v_row.verified_at is not null, 'provider', v_provider);
  end if;
  if not public.is_valid_phone(p_phone) then return jsonb_build_object('status', 'TELEFONO_INVALIDO'); end if;

  insert into public.access_requests (auth_user_id, email, name, phone, verified_at)
  values (v_uid, v_email, v_name, p_phone, case when v_provider = 'email' then now() end)
  on conflict (auth_user_id) do update set email = excluded.email, name = coalesce(excluded.name, access_requests.name),
    phone = excluded.phone,
    -- El correo de una cuenta con contraseña ya lo confirmó Supabase; en Google, un teléfono
    -- distinto deja sin efecto la verificación por código anterior.
    verified_at = case when v_provider = 'email' then coalesce(access_requests.verified_at, now())
                       when access_requests.phone = excluded.phone then access_requests.verified_at else null end,
    status = case when access_requests.status = 'RECHAZADA' then access_requests.status else 'PENDIENTE' end
  returning * into v_row;
  v_notify := v_row.status = 'PENDIENTE' and (v_row.notified_at is null or v_row.notified_at < now() - interval '1 day');
  if v_notify then update public.access_requests set notified_at = now() where id = v_row.id; end if;
  return jsonb_build_object('status', v_row.status, 'notify', v_notify, 'email', v_row.email, 'name', v_row.name,
    'phone', v_row.phone, 'verified', v_row.verified_at is not null, 'provider', v_provider);
end $$;

-- Solicitudes visibles y resolubles también por el encargado zonal.
create or replace function public.list_access_requests() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when (public.current_app_user()).role in ('ADMIN', 'ENCARGADO') then coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'email', r.email, 'name', r.name, 'phone', r.phone,
      'verified', r.verified_at is not null, 'createdAt', public.iso(r.created_at)) order by r.created_at)
    from public.access_requests r where r.status = 'PENDIENTE'), '[]'::jsonb) else '[]'::jsonb end
$$;

create or replace function public.resolve_access_request(p_email text, p_status text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
  v_row public.access_requests;
begin
  if me.id is null or me.role not in ('ADMIN', 'ENCARGADO') then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if p_status not in ('APROBADA', 'RECHAZADA') then return jsonb_build_object('status', 'DATOS_INVALIDOS'); end if;
  if p_status = 'APROBADA' and not exists (select 1 from public.users u where lower(u.email) = lower(p_email) and u.active) then
    return jsonb_build_object('status', 'NO_REGISTRADO');
  end if;
  update public.access_requests set status = p_status, resolved_at = now(), resolved_by_id = me.id
  where lower(email) = lower(p_email) and status = 'PENDIENTE'
  returning * into v_row;
  if v_row.id is null then return jsonb_build_object('status', 'SIN_SOLICITUD'); end if;
  return jsonb_build_object('status', 'OK', 'email', v_row.email, 'name', v_row.name);
end $$;
