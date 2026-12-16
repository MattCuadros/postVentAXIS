-- Recorrido guiado de bienvenida: avance por persona (capítulos vistos o saltados, descartado,
-- terminado). Lo lee y lo guarda solo la propia persona; no viaja en load_state.
alter table public.users add column if not exists onboarding jsonb;

create or replace function public.my_onboarding() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select u.onboarding from public.users u where u.auth_user_id = (select auth.uid()) and u.active
$$;
revoke execute on function public.my_onboarding() from public, anon;
grant execute on function public.my_onboarding() to authenticated;

create or replace function public.save_my_onboarding(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id text;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 4000
     or (p ? 'chapters' and jsonb_typeof(p->'chapters') <> 'object') then
    return jsonb_build_object('status', 'DATOS_INVALIDOS');
  end if;
  update public.users set onboarding = p where auth_user_id = (select auth.uid()) and active returning id into v_id;
  if v_id is null then return jsonb_build_object('status', 'SIN_SESION'); end if;
  return jsonb_build_object('status', 'OK');
end $$;
revoke execute on function public.save_my_onboarding(jsonb) from public, anon;
grant execute on function public.save_my_onboarding(jsonb) to authenticated;
