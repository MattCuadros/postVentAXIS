-- Solicitudes de acceso: quien entra con Google (dominio permitido) y no está en el directorio
-- deja una solicitud; el superadministrador la ve en Usuarios, le da perfil y se le avisa por correo.
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  name text,
  status text not null default 'PENDIENTE' check (status in ('PENDIENTE', 'APROBADA', 'RECHAZADA')),
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  resolved_at timestamptz,
  resolved_by_id text references public.users(id)
);
create index access_requests_status_idx on public.access_requests(status, created_at desc);
create index access_requests_resolved_by_idx on public.access_requests(resolved_by_id);
alter table public.access_requests enable row level security;
-- Sin políticas: solo se usa a través de las funciones siguientes.

-- La sesión actual (Google, dominio permitido, sin usuario en el directorio) deja su solicitud.
-- `notify` indica si corresponde avisar al superadministrador (la primera vez, y luego como máximo
-- una vez al día por persona, para no llenar la bandeja si reintenta).
create function public.request_access() returns jsonb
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
  if not exists (select 1 from public.auth_allowed_domains d where d.domain = split_part(v_email, '@', 2)) then
    return jsonb_build_object('status', 'DOMINIO');
  end if;
  if exists (select 1 from public.users u where lower(u.email) = v_email) then
    return jsonb_build_object('status', 'YA_REGISTRADO');
  end if;

  insert into public.access_requests (auth_user_id, email, name) values (v_uid, v_email, v_name)
  on conflict (auth_user_id) do update set email = excluded.email, name = coalesce(excluded.name, access_requests.name),
    status = case when access_requests.status = 'RECHAZADA' then access_requests.status else 'PENDIENTE' end
  returning * into v_row;
  v_notify := v_row.status = 'PENDIENTE' and (v_row.notified_at is null or v_row.notified_at < now() - interval '1 day');
  if v_notify then update public.access_requests set notified_at = now() where id = v_row.id; end if;
  return jsonb_build_object('status', v_row.status, 'notify', v_notify, 'email', v_row.email, 'name', v_row.name);
end $$;

-- Solicitudes pendientes (solo superadministrador).
create function public.list_access_requests() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when (public.current_app_user()).role = 'ADMIN' then coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'email', r.email, 'name', r.name, 'createdAt', public.iso(r.created_at)) order by r.created_at)
    from public.access_requests r where r.status = 'PENDIENTE'), '[]'::jsonb) else '[]'::jsonb end
$$;

-- Cierra una solicitud (solo superadministrador). APROBADA exige que el correo ya esté activo en el
-- directorio: así el aviso "ya puedes entrar" solo sale cuando de verdad puede entrar.
create function public.resolve_access_request(p_email text, p_status text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
  v_row public.access_requests;
begin
  if me.id is null or me.role <> 'ADMIN' then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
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

revoke execute on function public.request_access(), public.list_access_requests(), public.resolve_access_request(text, text) from public, anon;
grant execute on function public.request_access(), public.list_access_requests(), public.resolve_access_request(text, text) to authenticated;

-- Quien ya intentó entrar antes de existir las solicitudes queda registrado como pendiente.
insert into public.access_requests (auth_user_id, email, name, created_at)
select u.id, lower(u.email), coalesce(i.identity_data->>'full_name', i.identity_data->>'name'), u.created_at
from auth.users u join auth.identities i on i.user_id = u.id and i.provider = 'google'
where not exists (select 1 from public.users d where lower(d.email) = lower(u.email))
  and split_part(lower(u.email), '@', 2) in (select domain from public.auth_allowed_domains)
on conflict (auth_user_id) do nothing;
