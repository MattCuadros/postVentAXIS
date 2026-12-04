-- El ingreso y la solicitud de acceso con Google aceptan cualquier dominio (no solo @axisdc.cl).
-- Sigue siendo obligatorio: correo de Google verificado, y para entrar, usuario activo en el
-- directorio (lo da de alta el superadministrador). auth_allowed_domains queda sin uso.
create or replace function public.link_google_user() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_user public.users;
begin
  if v_uid is null then return jsonb_build_object('status', 'SIN_GOOGLE'); end if;
  select lower(i.identity_data->>'email') into v_email
  from auth.identities i
  where i.user_id = v_uid and i.provider = 'google'
    and coalesce((i.identity_data->>'email_verified')::boolean, false)
  limit 1;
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
  v_row public.access_requests;
  v_notify boolean;
begin
  select lower(i.identity_data->>'email'), coalesce(i.identity_data->>'full_name', i.identity_data->>'name')
    into v_email, v_name
  from auth.identities i
  where i.user_id = v_uid and i.provider = 'google' and coalesce((i.identity_data->>'email_verified')::boolean, false)
  limit 1;
  if v_email is null then return jsonb_build_object('status', 'SIN_GOOGLE'); end if;
  if exists (select 1 from public.users u where lower(u.email) = v_email) then
    return jsonb_build_object('status', 'YA_REGISTRADO');
  end if;

  if p_phone is null then
    select * into v_row from public.access_requests where auth_user_id = v_uid;
    return jsonb_build_object('status', coalesce(v_row.status, 'NUEVA'), 'email', v_email, 'name', v_name,
      'phone', v_row.phone, 'verified', v_row.verified_at is not null);
  end if;
  if not public.is_valid_phone(p_phone) then return jsonb_build_object('status', 'TELEFONO_INVALIDO'); end if;

  insert into public.access_requests (auth_user_id, email, name, phone) values (v_uid, v_email, v_name, p_phone)
  on conflict (auth_user_id) do update set email = excluded.email, name = coalesce(excluded.name, access_requests.name),
    phone = excluded.phone,
    verified_at = case when access_requests.phone = excluded.phone then access_requests.verified_at else null end,
    status = case when access_requests.status = 'RECHAZADA' then access_requests.status else 'PENDIENTE' end
  returning * into v_row;
  v_notify := v_row.status = 'PENDIENTE' and (v_row.notified_at is null or v_row.notified_at < now() - interval '1 day');
  if v_notify then update public.access_requests set notified_at = now() where id = v_row.id; end if;
  return jsonb_build_object('status', v_row.status, 'notify', v_notify, 'email', v_row.email, 'name', v_row.name, 'phone', v_row.phone);
end $$;
