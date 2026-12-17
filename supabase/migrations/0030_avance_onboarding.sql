-- Avance del Onboarding (cápsulas de Sixa, migración 0029): qué cápsulas vio cada persona.
--
-- Una cápsula cuenta como vista cuando el video llega al 90 % o termina. Cada persona lee solo su
-- propio avance; el Coordinador (ADMIN) puede leer el de todos para validar quién completó el 100 %.
-- Solo se escribe con la función mark_capsule_seen, que revisa que la cápsula sea del perfil.

create table if not exists public.capsule_progress (
  user_id text not null references public.users (id) on delete cascade,
  capsule_id text not null references public.training_capsules (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, capsule_id)
);

alter table public.capsule_progress enable row level security;

revoke all on public.capsule_progress from anon;
revoke insert, update, delete on public.capsule_progress from authenticated;
grant select on public.capsule_progress to authenticated;

drop policy if exists capsule_progress_read on public.capsule_progress;
create policy capsule_progress_read on public.capsule_progress
for select to authenticated
using (
  user_id = (select (public.current_app_user()).id)
  or (select (public.current_app_user()).role) = 'ADMIN'
);

create or replace function public.mark_capsule_seen(p_capsule text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.users := public.current_app_user();
begin
  if me.id is null then return jsonb_build_object('status', 'SIN_SESION'); end if;
  if not exists (
    select 1 from public.training_capsules c
    where c.id = p_capsule and c.active and me.role = any (c.roles)
  ) then
    return jsonb_build_object('status', 'SIN_PERMISO');
  end if;
  insert into public.capsule_progress (user_id, capsule_id) values (me.id, p_capsule)
  on conflict (user_id, capsule_id) do nothing;
  return jsonb_build_object('status', 'OK');
end $$;
revoke execute on function public.mark_capsule_seen(text) from public, anon;
grant execute on function public.mark_capsule_seen(text) to authenticated;
