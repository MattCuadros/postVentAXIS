-- Teléfono en la solicitud de acceso y verificación por código enviado al correo.
-- Los códigos los crea y valida solo el servidor de la app (clave service role): la tabla no tiene
-- políticas, así que nadie puede leerla ni escribirla desde el navegador.

alter table public.access_requests add column phone text, add column verified_at timestamptz;

create table public.verification_codes (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('SOLICITUD', 'TELEFONO')),
  email text not null,
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index verification_codes_user_idx on public.verification_codes(auth_user_id, purpose, created_at desc);
alter table public.verification_codes enable row level security;

-- Formato de teléfono chileno normalizado por la app: "+56 9 1234 5678".
create function public.is_valid_phone(p_phone text) returns boolean language sql immutable set search_path = public, pg_temp as
$$ select coalesce(p_phone ~ '^\+56 [0-9] [0-9]{4} [0-9]{4}$', false) $$;

-- request_access ahora recibe el teléfono. Sin teléfono solo informa el estado (no crea la solicitud).
drop function public.request_access();
create function public.request_access(p_phone text default null) returns jsonb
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

  if p_phone is null then
    select * into v_row from public.access_requests where auth_user_id = v_uid;
    return jsonb_build_object('status', coalesce(v_row.status, 'NUEVA'), 'email', v_email, 'name', v_name,
      'phone', v_row.phone, 'verified', v_row.verified_at is not null);
  end if;
  if not public.is_valid_phone(p_phone) then return jsonb_build_object('status', 'TELEFONO_INVALIDO'); end if;

  insert into public.access_requests (auth_user_id, email, name, phone) values (v_uid, v_email, v_name, p_phone)
  on conflict (auth_user_id) do update set email = excluded.email, name = coalesce(excluded.name, access_requests.name),
    phone = excluded.phone,
    -- Un teléfono distinto deja la verificación anterior sin efecto.
    verified_at = case when access_requests.phone = excluded.phone then access_requests.verified_at else null end,
    status = case when access_requests.status = 'RECHAZADA' then access_requests.status else 'PENDIENTE' end
  returning * into v_row;
  v_notify := v_row.status = 'PENDIENTE' and (v_row.notified_at is null or v_row.notified_at < now() - interval '1 day');
  if v_notify then update public.access_requests set notified_at = now() where id = v_row.id; end if;
  return jsonb_build_object('status', v_row.status, 'notify', v_notify, 'email', v_row.email, 'name', v_row.name, 'phone', v_row.phone);
end $$;
revoke execute on function public.request_access(text), public.is_valid_phone(text) from public, anon;
grant execute on function public.request_access(text) to authenticated;

-- La lista del superadministrador incluye el teléfono y si se verificó por correo.
create or replace function public.list_access_requests() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when (public.current_app_user()).role = 'ADMIN' then coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'email', r.email, 'name', r.name, 'phone', r.phone,
      'verified', r.verified_at is not null, 'createdAt', public.iso(r.created_at)) order by r.created_at)
    from public.access_requests r where r.status = 'PENDIENTE'), '[]'::jsonb) else '[]'::jsonb end
$$;

