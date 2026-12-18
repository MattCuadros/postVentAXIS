-- Límite de envíos por persona (propuestas de mejora e informes por correo), contado en la base de
-- datos: en Vercel cada servidor tenía su propia cuenta en memoria y la perdía al reiniciarse.
create table if not exists public.mail_send_events (
  id bigserial primary key,
  user_id text not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('FEEDBACK', 'INFORME')),
  created_at timestamptz not null default now()
);
create index if not exists mail_send_events_user_kind_idx on public.mail_send_events (user_id, kind, created_at desc);
alter table public.mail_send_events enable row level security;
-- Sin políticas: solo la función de abajo la lee y la escribe.

-- Reserva un envío para quien llama: OK si le quedan en la última hora; LIMITE si no.
create or replace function public.take_mail_slot(p_kind text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id text;
  v_limit int;
  v_count int;
begin
  v_limit := case p_kind when 'FEEDBACK' then 10 when 'INFORME' then 10 else null end;
  if v_limit is null then return jsonb_build_object('status', 'DATOS_INVALIDOS'); end if;
  select u.id into v_id from public.users u where u.auth_user_id = (select auth.uid()) and u.active;
  if v_id is null then return jsonb_build_object('status', 'SIN_SESION'); end if;
  perform pg_advisory_xact_lock(hashtext('mail:' || v_id || ':' || p_kind));
  delete from public.mail_send_events where user_id = v_id and created_at < now() - interval '1 day';
  select count(*) into v_count from public.mail_send_events
   where user_id = v_id and kind = p_kind and created_at > now() - interval '1 hour';
  if v_count >= v_limit then return jsonb_build_object('status', 'LIMITE'); end if;
  insert into public.mail_send_events (user_id, kind) values (v_id, p_kind);
  return jsonb_build_object('status', 'OK');
end $$;
revoke execute on function public.take_mail_slot(text) from public, anon;
grant execute on function public.take_mail_slot(text) to authenticated;
