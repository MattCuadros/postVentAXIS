-- Cambio del teléfono propio. Mientras la verificación por código no esté configurada, la persona lo
-- cambia directamente; cuando el servidor detecta que sí lo está (SMTP + clave de servidor), marca
-- `phone_verification_required` y desde ahí el cambio solo pasa por el código enviado al correo.
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
insert into public.app_settings (key, value) values ('phone_verification_required', 'false');

create function public.update_my_phone(p_phone text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id text;
begin
  if coalesce((select (value)::text = 'true' from public.app_settings where key = 'phone_verification_required'), false) then
    return jsonb_build_object('status', 'VERIFICACION_REQUERIDA');
  end if;
  if not public.is_valid_phone(p_phone) then return jsonb_build_object('status', 'TELEFONO_INVALIDO'); end if;
  update public.users set phone = p_phone where auth_user_id = (select auth.uid()) and active returning id into v_id;
  if v_id is null then return jsonb_build_object('status', 'SIN_SESION'); end if;
  return jsonb_build_object('status', 'OK', 'id', v_id, 'phone', p_phone);
end $$;
revoke execute on function public.update_my_phone(text) from public, anon;
grant execute on function public.update_my_phone(text) to authenticated;
